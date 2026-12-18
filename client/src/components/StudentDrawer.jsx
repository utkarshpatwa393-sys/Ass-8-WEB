import { useEffect, useId, useState } from 'react';
import {
  applyAiRecommendation,
  deleteStudent,
  updateProofDecision,
  updateStudent,
  verifyProofFile,
} from '../api.js';
import { ModalDialog } from './ModalDialog.jsx';

const STATUS_OPTIONS = ['Not Started', 'In Progress', 'Submitted', 'Verified', 'Discrepancy'];

export function StudentDrawer({
  student,
  columns,
  geminiConfigured,
  onClose,
  onRecordUpdated,
  onRecordDeleted,
}) {
  const [status, setStatus] = useState('Not Started');
  const [email, setEmail] = useState('');
  const [extraNote, setExtraNote] = useState('');
  const [documents, setDocuments] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveNotice, setSaveNotice] = useState('');

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [proofSlot, setProofSlot] = useState('panStudent');
  const [proofFile, setProofFile] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [copiedMsg, setCopiedMsg] = useState(false);

  const statusId = useId();
  const emailId = useId();
  const noteId = useId();
  const slotId = useId();
  const fileId = useId();

  useEffect(() => {
    if (!student) return;
    setStatus(student.status || 'Not Started');
    setEmail(student.email || '');
    setExtraNote(student.extraNote || '');
    setDocuments({ ...(student.documents || {}) });
    setSaveError('');
    setSaveNotice('');
    setConfirmDelete(false);
    setVerifyError('');
    setProofFile(null);
    setCopiedMsg(false);

    const firstMissing = student.audit?.missingRequiredDocs?.[0]?.key || 'panStudent';
    setProofSlot(firstMissing);
  }, [student]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!student) return;
    setSaving(true);
    setSaveError('');
    setSaveNotice('');
    try {
      const res = await updateStudent(student._id, {
        status,
        email,
        extraNote,
        documents,
      });
      onRecordUpdated(res.record);
      setSaveNotice('Record updated.');
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!student) return;
    setDeleting(true);
    setSaveError('');
    try {
      await deleteStudent(student._id);
      onRecordDeleted(student._id);
      onClose();
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleVerifyProof = async (e) => {
    e.preventDefault();
    if (!student || !proofFile) return;
    setVerifying(true);
    setVerifyError('');
    try {
      const res = await verifyProofFile(student._id, proofSlot, proofFile);
      onRecordUpdated(res.record);
      setProofFile(null);
      e.target.reset();
    } catch (err) {
      setVerifyError(err.message);
    } finally {
      setVerifying(false);
    }
  };

  const handleProofDecision = async (proofId, decision) => {
    if (!student) return;
    setVerifyError('');
    try {
      const res = await updateProofDecision(student._id, proofId, decision);
      onRecordUpdated(res.record);
    } catch (err) {
      setVerifyError(err.message);
    }
  };

  const handleApplyAiStatus = async () => {
    if (!student) return;
    setSaveError('');
    try {
      const res = await applyAiRecommendation(student.uid);
      onRecordUpdated(res.record);
      setSaveNotice('Applied AI recommended status.');
    } catch (err) {
      setSaveError(err.message);
    }
  };

  const copyFollowUp = async () => {
    const text = student?.aiTriage?.followUpMessage;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      setSaveError('Clipboard permission denied; copy text manually from the box.');
    }
  };

  return (
    <ModalDialog
      open={Boolean(student)}
      onClose={onClose}
      title={student ? `${student.studentName} (UID ${student.uid})` : 'Student Record'}
      subtitle={
        student
          ? `Row ${student.rowNumber ?? '—'} · ${student.cohort || 'B.Tech CSE 2026'} · ${
              student.audit?.checkedRequiredCount ?? 0
            }/${student.audit?.requiredTotal ?? 6} required documents checked`
          : ''
      }
      footer={
        student ? (
          <>
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  className="btn btn--danger"
                  disabled={deleting}
                  onClick={handleDelete}
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel Delete
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => setConfirmDelete(true)}
              >
                Delete Record
              </button>
            )}
            <button type="submit" form="student-edit-form" className="btn btn--primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        ) : null
      }
    >
      {student ? (
        <>
          {student.audit?.anomalies?.length > 0 ? (
            <div className="banner banner--error" role="region" aria-label="Detected discrepancies">
              <div>
                <strong>Detected discrepancies</strong>
                <ul className="anomaly-list" style={{ marginTop: '0.25rem' }}>
                  {student.audit.anomalies.map((a, idx) => (
                    <li key={idx}>{a.message}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {saveError ? (
            <div className="banner banner--error" role="alert">
              {saveError}
            </div>
          ) : null}

          {saveNotice ? (
            <div className="banner banner--ok" role="status">
              {saveNotice}
            </div>
          ) : null}

          <form id="student-edit-form" onSubmit={handleSave} className="stack-form">
            <div className="form-grid">
              <div className="field">
                <label htmlFor={statusId}>Submission Status</label>
                <select
                  id={statusId}
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor={emailId}>Student Email</label>
                <input
                  id={emailId}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@campus.edu.in"
                  autocomplete="email"
                />
              </div>
            </div>

            <fieldset className="checkbox-fieldset">
              <legend>Document Checklist (Columns D–J)</legend>
              <div className="checkbox-grid">
                {columns.map((col) => {
                  const id = `doc-${col.key}`;
                  const blankIssue = (student.cellIssues || []).find((c) => c.docKey === col.key);
                  return (
                    <div key={col.key} className="checkbox-row">
                      <input
                        id={id}
                        type="checkbox"
                        checked={Boolean(documents[col.key])}
                        onChange={(e) =>
                          setDocuments((prev) => ({ ...prev, [col.key]: e.target.checked }))
                        }
                      />
                      <label htmlFor={id}>
                        {col.fullName}
                        {blankIssue ? ' (blank cell)' : ''}
                      </label>
                    </div>
                  );
                })}
              </div>
            </fieldset>

            <div className="field">
              <label htmlFor={noteId}>Coordinator Extra Note</label>
              <textarea
                id={noteId}
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                placeholder="e.g. sirf Registration form checked, or sem marksheet pending"
              />
            </div>
          </form>

          {student.aiTriage?.summary ? (
            <section className="panel-box" aria-label="AI audit recommendation">
              <div className="proof-card-top" style={{ marginBottom: '0.5rem' }}>
                <h2 style={{ margin: 0 }}>AI Note Triage</h2>
                <button type="button" className="btn btn--sm" onClick={handleApplyAiStatus}>
                  Apply Recommended ({student.aiTriage.recommendedStatus})
                </button>
              </div>
              <p style={{ margin: '0 0 0.5rem', fontSize: '0.8125rem' }}>
                {student.aiTriage.summary}
              </p>
              {student.aiTriage.followUpMessage ? (
                <>
                  <div className="draft-box">{student.aiTriage.followUpMessage}</div>
                  <div style={{ marginTop: '0.5rem' }}>
                    <button type="button" className="btn btn--sm" onClick={copyFollowUp}>
                      {copiedMsg ? 'Copied message' : 'Copy follow-up message'}
                    </button>
                  </div>
                </>
              ) : null}
            </section>
          ) : null}

          <section className="panel-box" aria-label="Multimodal document proof verification">
            <h2>Verify Document Proof with Gemini</h2>
            {!geminiConfigured ? (
              <p className="field-hint" style={{ margin: '0 0 0.625rem' }}>
                Set <code>GEMINI_API_KEY</code> in <code>server/.env</code> to enable automated PDF/image verification.
              </p>
            ) : null}

            <form onSubmit={handleVerifyProof} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor={slotId}>Target Document Slot</label>
                  <select
                    id={slotId}
                    value={proofSlot}
                    onChange={(e) => setProofSlot(e.target.value)}
                  >
                    {columns.map((col) => (
                      <option key={col.key} value={col.key}>
                        {col.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor={fileId}>Document File (PDF, JPG, PNG, WebP)</label>
                  <input
                    id={fileId}
                    type="file"
                    accept=".pdf,image/jpeg,image/png,image/webp"
                    required
                    onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <button
                  type="submit"
                  className="btn"
                  disabled={verifying || !proofFile}
                >
                  {verifying ? 'Analyzing file...' : 'Scan & Verify Proof'}
                </button>
                {verifying ? (
                  <progress className="inline-progress" aria-label="Verifying uploaded document" />
                ) : null}
              </div>
            </form>

            {verifyError ? (
              <div className="banner banner--error" role="alert" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
                {verifyError}
              </div>
            ) : null}

            {student.proofs?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.875rem' }}>
                {student.proofs.map((proof) => {
                  const ai = proof.aiAnalysis || {};
                  return (
                    <div key={proof._id} className="proof-card">
                      <div className="proof-card-top">
                        <div>
                          <strong>{proof.originalName}</strong>{' '}
                          <span className="student-sub">→ slot: {proof.docKey}</span>
                        </div>
                        <span
                          className={`status-badge ${
                            proof.decision === 'accepted'
                              ? 'status-badge--ok'
                              : proof.decision === 'rejected'
                              ? 'status-badge--danger'
                              : 'status-badge--warn'
                          }`}
                        >
                          {proof.decision}
                        </span>
                      </div>

                      <div className="kv-row">
                        <span>
                          Detected: <strong>{ai.detectedType || 'Unknown'}</strong>
                        </span>
                        <span>
                          Name: <strong>{ai.extractedName || '—'}</strong> ({ai.nameMatch ? 'matches' : 'mismatch'})
                        </span>
                        <span>
                          Ref: <strong className="mono">{ai.docIdentifierHint || '—'}</strong>
                        </span>
                        <span>
                          Confidence: <strong>{Math.round((ai.confidence || 0) * 100)}%</strong>
                        </span>
                      </div>

                      {ai.summary ? (
                        <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
                          {ai.summary}
                        </p>
                      ) : null}

                      {ai.flags?.length > 0 ? (
                        <ul className="anomaly-list">
                          {ai.flags.map((flag, i) => (
                            <li key={i} className="anomaly-item">
                              {flag}
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={proof.decision === 'accepted'}
                          onClick={() => handleProofDecision(proof._id, 'accepted')}
                        >
                          Accept &amp; Check Slot
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={proof.decision === 'rejected'}
                          onClick={() => handleProofDecision(proof._id, 'rejected')}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </section>
        </>
      ) : null}
    </ModalDialog>
  );
}
