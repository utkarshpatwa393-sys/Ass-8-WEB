import express from 'express';
import multer from 'multer';
import { z } from 'zod';
import { DOCUMENT_COLUMNS, VALID_STATUSES } from '../config.js';
import { StudentRecord } from '../models/StudentRecord.js';
import { buildCohortSummary, evaluateRecord } from '../services/auditRules.js';
import { parseSheetText } from '../services/csvImport.js';
import { GeminiNotConfiguredError, verifyProofWithGemini } from '../services/geminiAudit.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only PDF, JPG, PNG, or WebP files up to 10 MB are accepted.'));
  },
});

const createStudentSchema = z.object({
  uid: z.string().trim().min(1, 'UID is required'),
  studentName: z.string().trim().min(2, 'Student name is required'),
  email: z.string().trim().email('Invalid email address').optional().or(z.literal('')),
  rowNumber: z.number().int().positive().nullable().optional(),
  cohort: z.string().trim().optional(),
  status: z.enum(VALID_STATUSES).optional(),
  extraNote: z.string().trim().optional(),
  documents: z
    .object({
      regForm: z.boolean().optional(),
      tenth: z.boolean().optional(),
      twelfth: z.boolean().optional(),
      aadharStudent: z.boolean().optional(),
      aadharParent: z.boolean().optional(),
      panStudent: z.boolean().optional(),
      semMarksheet: z.boolean().optional(),
    })
    .optional(),
});

const updateStudentSchema = createStudentSchema.partial().extend({
  clearCellIssueDocKey: z.string().optional(),
});

// GET /api/students
router.get('/', async (req, res) => {
  const { search = '', filter = 'all' } = req.query;
  const allDocs = await StudentRecord.find().sort({ rowNumber: 1, uid: 1 }).lean();
  const evaluated = allDocs.map(evaluateRecord);
  const summary = buildCohortSummary(evaluated);

  const q = String(search).trim().toLowerCase();
  const filtered = evaluated.filter((rec) => {
    if (filter === 'mismatch' && !rec.audit.hasMismatch) return false;
    if (filter === 'missing' && rec.audit.missingRequiredDocs.length === 0) return false;
    if (filter === 'complete' && rec.audit.auditState !== 'complete') return false;
    if (filter === 'not_started' && rec.audit.auditState !== 'not_started') return false;

    if (!q) return true;
    const haystack = [
      rec.studentName,
      rec.uid,
      rec.email,
      rec.extraNote,
      rec.status,
      ...rec.audit.missingRequiredDocs.map((d) => d.label),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  res.json({
    records: filtered,
    summary,
    columns: DOCUMENT_COLUMNS,
  });
});

// POST /api/students
router.post('/', async (req, res) => {
  const parsed = createStudentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payload' });
  }

  const existing = await StudentRecord.findOne({ uid: parsed.data.uid });
  if (existing) {
    return res.status(409).json({ error: `A student with UID ${parsed.data.uid} already exists.` });
  }

  const created = await StudentRecord.create(parsed.data);
  return res.status(201).json({ record: evaluateRecord(created) });
});

// POST /api/students/import/preview
router.post('/import/preview', async (req, res) => {
  const text = req.body?.csvText;
  try {
    const parsedRows = parseSheetText(text);
    const preview = parsedRows.map((row) => evaluateRecord(row));
    res.json({
      records: preview,
      summary: buildCohortSummary(preview),
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/students/import
router.post('/import', async (req, res) => {
  const text = req.body?.csvText;
  const mode = req.body?.mode === 'replace' ? 'replace' : 'upsert';

  let parsedRows;
  try {
    parsedRows = parseSheetText(text);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  if (mode === 'replace') {
    await StudentRecord.deleteMany({});
  }

  let upserted = 0;
  for (const row of parsedRows) {
    await StudentRecord.findOneAndUpdate(
      { uid: row.uid },
      {
        $set: {
          rowNumber: row.rowNumber,
          studentName: row.studentName,
          email: row.email,
          cohort: row.cohort,
          status: row.status,
          documents: row.documents,
          cellIssues: row.cellIssues,
          extraNote: row.extraNote,
        },
      },
      { returnDocument: 'after', upsert: true }
    );
    upserted += 1;
  }

  const allDocs = await StudentRecord.find().sort({ rowNumber: 1, uid: 1 }).lean();
  const evaluated = allDocs.map(evaluateRecord);
  return res.status(201).json({
    importedCount: upserted,
    records: evaluated,
    summary: buildCohortSummary(evaluated),
  });
});

// PATCH /api/students/:id
router.patch('/:id', async (req, res) => {
  const parsed = updateStudentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload' });
  }

  const record = await StudentRecord.findById(req.params.id);
  if (!record) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  const { documents, clearCellIssueDocKey, ...rest } = parsed.data;
  Object.assign(record, rest);

  if (documents) {
    for (const [key, val] of Object.entries(documents)) {
      if (typeof val === 'boolean') {
        record.documents[key] = val;
        // Clear blank-cell issue once a coordinator manually checks/unchecks it
        record.cellIssues = record.cellIssues.filter((issue) => issue.docKey !== key);
      }
    }
  }

  if (clearCellIssueDocKey) {
    record.cellIssues = record.cellIssues.filter((issue) => issue.docKey !== clearCellIssueDocKey);
  }

  await record.save();
  return res.json({ record: evaluateRecord(record) });
});

// DELETE /api/students/:id
router.delete('/:id', async (req, res) => {
  const deleted = await StudentRecord.findByIdAndDelete(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Student record not found.' });
  }
  return res.json({ ok: true });
});

// POST /api/students/:id/verify-proof
router.post('/:id/verify-proof', upload.single('file'), async (req, res) => {
  const docKey = String(req.body?.docKey || '');
  const validKey = DOCUMENT_COLUMNS.some((d) => d.key === docKey);
  if (!validKey) {
    return res.status(400).json({ error: 'Invalid document slot selected.' });
  }

  if (!req.file) {
    return res.status(400).json({ error: 'Attach a PDF, JPG, PNG, or WebP document to verify.' });
  }

  const record = await StudentRecord.findById(req.params.id);
  if (!record) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  try {
    const analysis = await verifyProofWithGemini({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      expectedDocKey: docKey,
      studentName: record.studentName,
    });

    const autoAccept =
      analysis.matchesSlot &&
      analysis.nameMatch &&
      analysis.legibility !== 'unreadable' &&
      analysis.confidence >= 0.75;

    record.proofs.unshift({
      docKey,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      aiAnalysis: analysis,
      decision: autoAccept ? 'accepted' : 'pending',
    });

    if (autoAccept) {
      record.documents[docKey] = true;
      record.cellIssues = record.cellIssues.filter((issue) => issue.docKey !== docKey);
    }

    await record.save();
    return res.json({ record: evaluateRecord(record), analysis });
  } catch (err) {
    if (err instanceof GeminiNotConfiguredError) {
      return res.status(503).json({ error: err.message, code: 'GEMINI_NOT_CONFIGURED' });
    }
    throw err;
  }
});

// PATCH /api/students/:id/proofs/:proofId
router.patch('/:id/proofs/:proofId', async (req, res) => {
  const decision = req.body?.decision;
  if (!['accepted', 'rejected', 'pending'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be accepted, rejected, or pending.' });
  }

  const record = await StudentRecord.findById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Student record not found.' });

  const proof = record.proofs.id(req.params.proofId);
  if (!proof) return res.status(404).json({ error: 'Proof entry not found.' });

  proof.decision = decision;
  if (decision === 'accepted') {
    record.documents[proof.docKey] = true;
    record.cellIssues = record.cellIssues.filter((issue) => issue.docKey !== proof.docKey);
  } else if (decision === 'rejected') {
    record.documents[proof.docKey] = false;
  }

  await record.save();
  return res.json({ record: evaluateRecord(record) });
});

export default router;
