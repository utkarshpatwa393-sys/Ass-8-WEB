import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { config, DOCUMENT_COLUMNS, VALID_STATUSES } from '../config.js';

export class GeminiNotConfiguredError extends Error {
  constructor() {
    super('GEMINI_API_KEY is not configured in server/.env.');
    this.name = 'GeminiNotConfiguredError';
    this.statusCode = 503;
  }
}

export function isGeminiConfigured() {
  return Boolean(config.geminiApiKey);
}

function getClient(timeoutMs = 25_000) {
  if (!config.geminiApiKey) {
    throw new GeminiNotConfiguredError();
  }
  return new GoogleGenAI({
    apiKey: config.geminiApiKey,
    httpOptions: { timeout: timeoutMs },
  });
}

const proofResultSchema = z.object({
  detectedType: z.string(),
  matchesSlot: z.boolean(),
  extractedName: z.string(),
  nameMatch: z.boolean(),
  docIdentifierHint: z.string(),
  legibility: z.enum(['clear', 'partial', 'unreadable']),
  confidence: z.number().min(0).max(1),
  summary: z.string(),
  flags: z.array(z.string()),
});

const proofJsonSchema = {
  type: 'object',
  properties: {
    detectedType: {
      type: 'string',
      description:
        'Identified document type, e.g. Registration Form, 10th Marksheet, 12th Marksheet, Aadhar - Student, Aadhar - Parent, PAN - Student, Semester Marksheet, or Unrelated.',
    },
    matchesSlot: {
      type: 'boolean',
      description: 'True only if the uploaded document actually matches the expected document slot.',
    },
    extractedName: {
      type: 'string',
      description: 'Primary person name printed on the document, or empty string if unreadable.',
    },
    nameMatch: {
      type: 'boolean',
      description:
        'True if the name matches the student record (for Aadhar - Parent, true if parent surname/guardian context plausibly aligns or student name appears as ward).',
    },
    docIdentifierHint: {
      type: 'string',
      description:
        'Masked last-4 identifier or issuing board/year (e.g. "XXXX-4821", "CBSE 2023"). Never output full unmasked Aadhar or PAN numbers.',
    },
    legibility: {
      type: 'string',
      enum: ['clear', 'partial', 'unreadable'],
    },
    confidence: {
      type: 'number',
      description: 'Confidence score from 0.0 to 1.0.',
    },
    summary: {
      type: 'string',
      description: 'One concise sentence summarizing what was verified or why it failed.',
    },
    flags: {
      type: 'array',
      items: { type: 'string' },
      description: 'Short concrete discrepancy flags, if any.',
    },
  },
  required: [
    'detectedType',
    'matchesSlot',
    'extractedName',
    'nameMatch',
    'docIdentifierHint',
    'legibility',
    'confidence',
    'summary',
    'flags',
  ],
};

export async function verifyProofWithGemini({
  buffer,
  mimeType,
  expectedDocKey,
  studentName,
}) {
  const ai = getClient();
  const docMeta = DOCUMENT_COLUMNS.find((d) => d.key === expectedDocKey);
  const expectedLabel = docMeta ? docMeta.fullName : expectedDocKey;

  const base64Data = buffer.toString('base64');
  const mediaPart =
    mimeType === 'application/pdf'
      ? { type: 'document', data: base64Data, mime_type: 'application/pdf' }
      : { type: 'image', data: base64Data, mime_type: mimeType };

  const prompt = [
    `You are auditing a student onboarding document for "${studentName}".`,
    `Expected document slot: "${expectedLabel}" (key: ${expectedDocKey}).`,
    'Inspect the attached file carefully:',
    '1. Identify what document it actually is.',
    '2. Verify whether it matches the expected document slot.',
    `3. Extract the holder name and check alignment with "${studentName}" (if the slot is Aadhar - Parent, note whether a guardian/parent relationship or shared surname aligns).`,
    '4. Never output full government ID numbers — mask Aadhar/PAN numbers to show only the last 4 characters (e.g. XXXX-1234).',
    '5. Rate legibility and list any concrete discrepancy flags.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: config.geminiModel,
    input: [{ type: 'text', text: prompt }, mediaPart],
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: proofJsonSchema,
    },
  });

  if (!interaction.output_text) {
    throw new Error('Gemini returned an empty response during proof verification.');
  }

  return proofResultSchema.parse(JSON.parse(interaction.output_text));
}

const batchAuditSchema = z.object({
  results: z.array(
    z.object({
      uid: z.string(),
      recommendedStatus: z.enum(VALID_STATUSES),
      inferredCheckedDocs: z.array(z.string()),
      inferredMissingDocs: z.array(z.string()),
      summary: z.string(),
      followUpMessage: z.string(),
    })
  ),
});

const batchAuditJsonSchema = {
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          uid: { type: 'string' },
          recommendedStatus: { type: 'string', enum: VALID_STATUSES },
          inferredCheckedDocs: { type: 'array', items: { type: 'string' } },
          inferredMissingDocs: { type: 'array', items: { type: 'string' } },
          summary: { type: 'string' },
          followUpMessage: { type: 'string' },
        },
        required: [
          'uid',
          'recommendedStatus',
          'inferredCheckedDocs',
          'inferredMissingDocs',
          'summary',
          'followUpMessage',
        ],
      },
    },
  },
  required: ['results'],
};

export async function analyzeCohortNotesWithGemini(evaluatedRecords) {
  const ai = getClient();

  const targets = evaluatedRecords
    .filter(
      (r) => r.audit.hasMismatch || Boolean(r.extraNote?.trim()) || r.audit.missingRequiredDocs.length > 0
    )
    .sort((a, b) => {
      const score = (r) => (r.audit.hasMismatch ? 4 : 0) + (r.extraNote?.trim() ? 2 : 0);
      return score(b) - score(a);
    });

  if (targets.length === 0) {
    return [];
  }

  const compactInput = targets.slice(0, 15).map((r) => ({
    uid: r.uid,
    rowNumber: r.rowNumber,
    studentName: r.studentName,
    status: r.status,
    documents: r.documents,
    extraNote: r.extraNote,
    cellIssues: (r.cellIssues || []).map((c) => c.message),
    deterministicAnomalies: r.audit.anomalies.map((a) => a.message),
  }));

  const validKeysList = DOCUMENT_COLUMNS.map((c) => `${c.key} (${c.fullName})`).join(', ');

  const prompt = [
    'You are an operations auditor cleaning up a student document verification sheet.',
    'Coordinator notes may be in English or Hinglish (for example: "sirf Registration form checked", "cell I71 blank hai, checkbox nahi hai", "sem marksheet").',
    `Valid document keys: ${validKeysList}.`,
    'For each student record below:',
    '1. Determine the accurate recommendedStatus from: Not Started, In Progress, Submitted, Verified, Discrepancy.',
    '2. List inferredCheckedDocs (keys from the valid list) and inferredMissingDocs (keys from required docs: regForm, tenth, twelfth, aadharStudent, aadharParent, panStudent).',
    '3. Write a concise 1-sentence audit summary explaining any spreadsheet mismatch or note conflict.',
    '4. Write a short, polite, direct followUpMessage addressed to the student listing the exact pending documents (if all required docs are present, state no follow-up needed).',
    '',
    JSON.stringify(compactInput),
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: prompt,
    generation_config: {
      thinking_level: 'minimal',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: batchAuditJsonSchema,
    },
  });

  if (!interaction.output_text) {
    throw new Error('Gemini returned an empty response during cohort audit.');
  }

  const parsed = batchAuditSchema.parse(JSON.parse(interaction.output_text));
  return parsed.results;
}
