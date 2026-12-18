import { parse } from 'csv-parse/sync';
import { DOCUMENT_COLUMNS, VALID_STATUSES } from '../config.js';

const HEADER_ALIASES = {
  rowNumber: ['row', 'row #', 'row_no', 'sr', 's.no', 'sno'],
  uid: ['uid', 'id', 'student uid', 'roll', 'roll no', 'roll_no'],
  studentName: ['student name', 'name', 'student', 'full name'],
  email: ['email', 'mail', 'student email'],
  cohort: ['cohort', 'batch', 'program'],
  status: ['status', 'submission status', 'state'],
  extraNote: ['extra note', 'extra', 'notes', 'note', 'remarks', 'comment'],
  regForm: ['reg form', 'registration form', 'reg. form', 'regform'],
  tenth: ['10th', '10th marksheet', 'tenth', 'class 10'],
  twelfth: ['12th', '12th marksheet', 'twelfth', 'class 12'],
  aadharStudent: ['aadhar- student', 'aadhar - student', 'aadhar student', 'student aadhar', 'aadhaar student'],
  aadharParent: ['aadhar- parent', 'aadhar - parent', 'aadhar parent', 'parent aadhar', 'aadhaar parent'],
  panStudent: ['pan- student', 'pan - student', 'pan student', 'student pan', 'pan'],
  semMarksheet: ['sem marksheet', 'sem sheet', 'semester marksheet', 'sem'],
};

function normalizeHeader(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function matchColumn(header) {
  const normalized = normalizeHeader(header);
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(normalized)) return field;
  }
  return null;
}

function parseBoolCell(raw) {
  if (raw === undefined || raw === null) return { value: false, blank: true };
  const text = String(raw).trim();
  if (!text) return { value: false, blank: true };

  const lower = text.toLowerCase();
  if (['true', '1', 'yes', 'y', 'checked', 'tick', 'done', 'ok', 'x', '✓', '✔'].includes(lower)) {
    return { value: true, blank: false };
  }
  if (['false', '0', 'no', 'n', 'unchecked', 'missing', '-', '—'].includes(lower)) {
    return { value: false, blank: false };
  }
  return { value: false, blank: false, invalidText: text };
}

function normalizeStatus(raw) {
  const text = String(raw || '').trim();
  if (!text) return 'Not Started';
  const exact = VALID_STATUSES.find((s) => s.toLowerCase() === text.toLowerCase());
  if (exact) return exact;
  const lower = text.toLowerCase();
  if (lower.includes('submit')) return 'Submitted';
  if (lower.includes('verif') || lower.includes('complete')) return 'Verified';
  if (lower.includes('progress') || lower.includes('partial')) return 'In Progress';
  if (lower.includes('mismatch') || lower.includes('discrep') || lower.includes('flag')) return 'Discrepancy';
  return 'Not Started';
}

export function parseSheetText(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    throw new Error('Spreadsheet input is empty.');
  }

  // Detect tab-delimited copies directly from Google Sheets / Notion
  const firstLine = trimmed.split(/\r?\n/)[0] || '';
  const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';

  const rows = parse(trimmed, {
    delimiter,
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
  });

  if (rows.length < 2) {
    throw new Error('Expected a header row and at least one student row.');
  }

  const headers = rows[0];
  const columnMap = headers.map((h) => matchColumn(h));

  if (!columnMap.includes('studentName') || !columnMap.includes('uid')) {
    throw new Error(
      'Missing required columns. Include at least "Student Name" and "UID" headers.'
    );
  }

  const parsedRecords = [];
  const docColumnByKey = Object.fromEntries(DOCUMENT_COLUMNS.map((c) => [c.key, c]));

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const record = {
      rowNumber: i + 1,
      uid: '',
      studentName: '',
      email: '',
      cohort: 'B.Tech CSE 2026',
      status: 'Not Started',
      extraNote: '',
      documents: {
        regForm: false,
        tenth: false,
        twelfth: false,
        aadharStudent: false,
        aadharParent: false,
        panStudent: false,
        semMarksheet: false,
      },
      cellIssues: [],
    };

    for (let colIdx = 0; colIdx < columnMap.length; colIdx += 1) {
      const field = columnMap[colIdx];
      if (!field) continue;
      const rawVal = row[colIdx] ?? '';

      if (field === 'rowNumber') {
        const num = Number.parseInt(String(rawVal), 10);
        if (!Number.isNaN(num) && num > 0) record.rowNumber = num;
      } else if (field === 'uid') {
        record.uid = String(rawVal).trim();
      } else if (field === 'studentName') {
        record.studentName = String(rawVal).trim();
      } else if (field === 'email') {
        record.email = String(rawVal).trim();
      } else if (field === 'cohort') {
        if (String(rawVal).trim()) record.cohort = String(rawVal).trim();
      } else if (field === 'status') {
        record.status = normalizeStatus(rawVal);
      } else if (field === 'extraNote') {
        record.extraNote = String(rawVal).trim();
      } else if (field in record.documents) {
        const parsed = parseBoolCell(rawVal);
        record.documents[field] = parsed.value;
        const meta = docColumnByKey[field];
        const cellRef = meta ? `${meta.colLetter}${record.rowNumber}` : '';

        if (parsed.blank && meta?.required) {
          record.cellIssues.push({
            docKey: field,
            cellRef,
            issueType: 'blank_checkbox',
            message: `Cell ${cellRef} (${meta.fullName}) is blank instead of a boolean checkbox.`,
          });
        } else if (parsed.invalidText && meta) {
          record.cellIssues.push({
            docKey: field,
            cellRef,
            issueType: 'invalid_value',
            message: `Cell ${cellRef} (${meta.fullName}) has unexpected value "${parsed.invalidText}".`,
          });
        }
      }
    }

    if (record.uid && record.studentName) {
      parsedRecords.push(record);
    }
  }

  if (parsedRecords.length === 0) {
    throw new Error('No valid rows found with both UID and Student Name.');
  }

  return parsedRecords;
}
