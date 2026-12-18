import { DOCUMENT_COLUMNS, REQUIRED_DOC_KEYS } from '../config.js';

export function evaluateRecord(doc) {
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const documents = plain.documents || {};

  const checkedRequiredCount = REQUIRED_DOC_KEYS.filter((k) => Boolean(documents[k])).length;
  const totalCheckedCount = DOCUMENT_COLUMNS.filter((c) => Boolean(documents[c.key])).length;

  const missingRequiredDocs = DOCUMENT_COLUMNS.filter(
    (c) => c.required && !Boolean(documents[c.key])
  ).map((c) => ({ key: c.key, label: c.fullName, shortLabel: c.label }));

  const anomalies = [];
  const status = plain.status || 'Not Started';
  const cellIssues = Array.isArray(plain.cellIssues) ? plain.cellIssues : [];
  const proofs = Array.isArray(plain.proofs) ? plain.proofs : [];

  if ((status === 'Submitted' || status === 'Verified') && totalCheckedCount === 0) {
    anomalies.push({
      code: 'status_zero_docs',
      severity: 'high',
      message: `Status is "${status}" but all document checkboxes (D–J) are unchecked.`,
    });
  } else if (status === 'Verified' && missingRequiredDocs.length > 0) {
    anomalies.push({
      code: 'verified_incomplete',
      severity: 'high',
      message: `Marked "Verified" while missing ${missingRequiredDocs.map((d) => d.shortLabel).join(', ')}.`,
    });
  } else if (status === 'Submitted' && missingRequiredDocs.length > 0) {
    anomalies.push({
      code: 'submitted_incomplete',
      severity: 'medium',
      message: `Marked "Submitted" with ${missingRequiredDocs.length} required document(s) still unchecked.`,
    });
  }

  if (status === 'Not Started' && totalCheckedCount > 0) {
    anomalies.push({
      code: 'not_started_with_docs',
      severity: 'medium',
      message: `Status is "Not Started" even though ${totalCheckedCount} document(s) are checked.`,
    });
  }

  for (const issue of cellIssues) {
    anomalies.push({
      code: issue.issueType || 'blank_checkbox',
      severity: 'medium',
      message: issue.message,
    });
  }

  for (const proof of proofs) {
    if (proof.decision === 'rejected') {
      anomalies.push({
        code: 'rejected_proof',
        severity: 'high',
        message: `Uploaded file "${proof.originalName}" for ${proof.docKey} was marked rejected.`,
      });
    } else if (proof.aiAnalysis && proof.aiAnalysis.matchesSlot === false) {
      anomalies.push({
        code: 'proof_slot_mismatch',
        severity: 'high',
        message: `Proof "${proof.originalName}" looks like "${proof.aiAnalysis.detectedType}", not ${proof.docKey}.`,
      });
    } else if (proof.aiAnalysis && proof.aiAnalysis.nameMatch === false && proof.aiAnalysis.extractedName) {
      anomalies.push({
        code: 'proof_name_mismatch',
        severity: 'medium',
        message: `Name on proof ("${proof.aiAnalysis.extractedName}") differs from "${plain.studentName}".`,
      });
    }
  }

  let suggestedStatus = 'Not Started';
  if (checkedRequiredCount === REQUIRED_DOC_KEYS.length) {
    suggestedStatus = status === 'Verified' ? 'Verified' : 'Submitted';
  } else if (totalCheckedCount > 0) {
    suggestedStatus = 'In Progress';
  }

  let auditState = 'incomplete';
  if (anomalies.length > 0 || status === 'Discrepancy') {
    auditState = 'mismatch';
  } else if (checkedRequiredCount === REQUIRED_DOC_KEYS.length) {
    auditState = 'complete';
  } else if (totalCheckedCount === 0) {
    auditState = 'not_started';
  }

  return {
    ...plain,
    audit: {
      checkedRequiredCount,
      requiredTotal: REQUIRED_DOC_KEYS.length,
      totalCheckedCount,
      missingRequiredDocs,
      anomalies,
      hasMismatch: anomalies.length > 0 || status === 'Discrepancy',
      auditState,
      suggestedStatus,
    },
  };
}

export function buildCohortSummary(evaluatedRecords) {
  let complete = 0;
  let incomplete = 0;
  let notStarted = 0;
  let flaggedMismatches = 0;
  let blankCellCount = 0;

  for (const r of evaluatedRecords) {
    if (r.audit.hasMismatch) flaggedMismatches += 1;
    if (r.audit.auditState === 'complete') complete += 1;
    else if (r.audit.auditState === 'not_started') notStarted += 1;
    else incomplete += 1;
    blankCellCount += Array.isArray(r.cellIssues) ? r.cellIssues.length : 0;
  }

  return {
    total: evaluatedRecords.length,
    complete,
    incomplete,
    notStarted,
    flaggedMismatches,
    blankCellCount,
  };
}
