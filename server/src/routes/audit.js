import express from 'express';
import { config } from '../config.js';
import { StudentRecord } from '../models/StudentRecord.js';
import { evaluateRecord } from '../services/auditRules.js';
import {
  analyzeCohortNotesWithGemini,
  GeminiNotConfiguredError,
  isGeminiConfigured,
} from '../services/geminiAudit.js';

const router = express.Router();

// GET /api/audit/status
router.get('/status', async (_req, res) => {
  res.json({
    geminiConfigured: isGeminiConfigured(),
    geminiModel: config.geminiModel,
  });
});

// POST /api/audit/analyze
router.post('/analyze', async (_req, res) => {
  const docs = await StudentRecord.find().sort({ rowNumber: 1, uid: 1 });
  const evaluated = docs.map(evaluateRecord);

  try {
    const aiResults = await analyzeCohortNotesWithGemini(evaluated);
    const now = new Date();

    const ops = aiResults.map((result) => ({
      updateOne: {
        filter: { uid: result.uid },
        update: {
          $set: {
            aiTriage: {
              lastAnalyzedAt: now,
              recommendedStatus: result.recommendedStatus,
              inferredCheckedDocs: result.inferredCheckedDocs,
              inferredMissingDocs: result.inferredMissingDocs,
              summary: result.summary,
              followUpMessage: result.followUpMessage,
            },
          },
        },
      },
    }));

    if (ops.length > 0) {
      await StudentRecord.bulkWrite(ops);
    }

    const updated = (await StudentRecord.find().sort({ rowNumber: 1, uid: 1 }).lean()).map(
      evaluateRecord
    );

    return res.json({
      analyzedCount: aiResults.length,
      records: updated,
    });
  } catch (err) {
    if (err instanceof GeminiNotConfiguredError) {
      return res.status(503).json({ error: err.message, code: 'GEMINI_NOT_CONFIGURED' });
    }
    return res.status(502).json({
      error: err?.message || 'Gemini audit request failed.',
    });
  }
});

// POST /api/audit/apply-status
router.post('/apply-status', async (req, res) => {
  const uid = String(req.body?.uid || '').trim();
  if (!uid) return res.status(400).json({ error: 'UID is required.' });

  const record = await StudentRecord.findOne({ uid });
  if (!record) return res.status(404).json({ error: 'Student record not found.' });

  const recommended = record.aiTriage?.recommendedStatus;
  if (!recommended) {
    return res.status(400).json({ error: 'No AI recommended status stored for this record.' });
  }

  record.status = recommended;
  for (const key of record.aiTriage.inferredCheckedDocs || []) {
    if (key in record.documents) {
      record.documents[key] = true;
      record.cellIssues = record.cellIssues.filter((issue) => issue.docKey !== key);
    }
  }
  await record.save();

  return res.json({ record: evaluateRecord(record) });
});

export default router;
