import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const config = {
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/docledger',
  geminiApiKey: (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim(),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  autoSeed: process.env.AUTO_SEED !== 'false',
};

export const DOCUMENT_COLUMNS = [
  { key: 'regForm', label: 'Reg. Form', fullName: 'Registration Form', colLetter: 'D', required: true },
  { key: 'tenth', label: '10th', fullName: '10th Marksheet', colLetter: 'E', required: true },
  { key: 'twelfth', label: '12th', fullName: '12th Marksheet', colLetter: 'F', required: true },
  { key: 'aadharStudent', label: 'Aadhar (S)', fullName: 'Aadhar - Student', colLetter: 'G', required: true },
  { key: 'aadharParent', label: 'Aadhar (P)', fullName: 'Aadhar - Parent', colLetter: 'H', required: true },
  { key: 'panStudent', label: 'PAN (S)', fullName: 'PAN - Student', colLetter: 'I', required: true },
  { key: 'semMarksheet', label: 'Sem Sheet', fullName: 'Semester Marksheet', colLetter: 'J', required: false },
];

export const REQUIRED_DOC_KEYS = DOCUMENT_COLUMNS.filter((c) => c.required).map((c) => c.key);

export const VALID_STATUSES = [
  'Not Started',
  'In Progress',
  'Submitted',
  'Verified',
  'Discrepancy',
];
