import { useState } from 'react';
import { applyAiRecommendation, runBatchAiAudit } from '../api.js';
import { ModalDialog } from './ModalDialog.jsx';

export function AuditModal({
  open,
  onClose,
  records,
  geminiConfigured,
  onAuditCompleted,
  onRecordUpdated,
}) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedUid, setCopiedUid] = useState('');

  const flaggedOrWithNotes = records.filter(
    (r) => r.audit.hasMismatch || Boolean(r.aiTriage?.summary) || r.audit.missingRequiredDocs.length > 0
  );

  const handleRunAudit = async () => {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const res = await runBatchAiAudit();
      onAuditCompleted(res.records);
      setNotice(`Gemini audited ${res.analyzedCount} student record(s) and drafted follow-up messages.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const handleApplyFix = async (uid) => {
    setError('');
    try {
      const res = await applyAiRecommendation(uid);
      onRecordUpdated(res.record);
      setNotice(`Updated record UID ${uid} using AI recommendation.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCopy = async (uid, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedUid(uid);
      setTimeout(() => setCopiedUid(''), 2000);
    } catch {
      setError('Clipboard access blocked by browser.');
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Cohort AI Audit & Follow-up Drafter"
      subtitle="Reconcile Hinglish/freeform coordinator notes against checkbox states and draft concise missing-document reminders."
      footer={
        <button
          type="button"
          className="btn btn--primary"
          disabled={running}
          onClick={handleRunAudit}
        >
          {running ? 'Running Gemini Audit...' : 'Run Gemini Audit'}
        </button>
      }
    >
      {!geminiConfigured ? (
        <div className="banner banner--warn">
          <span>
            <code>GEMINI_API_KEY</code> is not set in <code>server/.env</code>. Deterministic rule checks below still work; add a Gemini key to run AI note parsing and message drafting.
          </span>
        </div>
      ) : null}

      {running ? (
        <div className="loading-line">
          <progress className="inline-progress" aria-label="Running batch AI audit" />
          <span>Sending flagged notes and status conflicts to Gemini...</span>
        </div>
      ) : null}

      {error ? (
        <div className="banner banner--error" role="alert">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="banner banner--ok" role="status">
          {notice}
        </div>
      ) : null}

      {flaggedOrWithNotes.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
          All records are currently verified with no missing documents or mismatches.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
          {flaggedOrWithNotes.map((rec) => {
            const hasAi = Boolean(rec.aiTriage?.summary);
            const canApply =
              hasAi &&
              rec.aiTriage.recommendedStatus &&
              rec.aiTriage.recommendedStatus !== rec.status;

            return (
              <div key={rec._id} className="proof-card">
                <div className="proof-card-top">
                  <div>
                    <strong>{rec.studentName}</strong>{' '}
                    <span className="mono">(UID {rec.uid})</span>
                  </div>
                  <span
                    className={`status-badge ${
                      rec.audit.hasMismatch ? 'status-badge--danger' : 'status-badge--warn'
                    }`}
                  >
                    {rec.status}
                    {hasAi && rec.aiTriage.recommendedStatus !== rec.status
                      ? ` → ${rec.aiTriage.recommendedStatus}`
                      : ''}
                  </span>
                </div>

                {rec.extraNote ? (
                  <div className="student-sub">Coordinator note: “{rec.extraNote}”</div>
                ) : null}

                {rec.audit.anomalies.length > 0 ? (
                  <ul className="anomaly-list">
                    {rec.audit.anomalies.map((a, idx) => (
                      <li key={idx} className="anomaly-item">
                        {a.message}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {hasAi ? (
                  <>
                    <p style={{ margin: 0, fontSize: '0.8125rem' }}>{rec.aiTriage.summary}</p>
                    {rec.aiTriage.followUpMessage ? (
                      <div className="draft-box">{rec.aiTriage.followUpMessage}</div>
                    ) : null}
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {rec.aiTriage.followUpMessage ? (
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => handleCopy(rec.uid, rec.aiTriage.followUpMessage)}
                        >
                          {copiedUid === rec.uid ? 'Copied' : 'Copy Message'}
                        </button>
                      ) : null}
                      {canApply ? (
                        <button
                          type="button"
                          className="btn btn--sm btn--primary"
                          onClick={() => handleApplyFix(rec.uid)}
                        >
                          Set Status to {rec.aiTriage.recommendedStatus}
                        </button>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <div className="student-sub">
                    Missing: {rec.audit.missingRequiredDocs.map((d) => d.shortLabel).join(', ') || 'None'} ·
                    Suggested status: {rec.audit.suggestedStatus}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </ModalDialog>
  );
}
