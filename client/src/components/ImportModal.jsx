import { useId, useState } from 'react';
import { commitCsvImport, previewCsvImport } from '../api.js';
import { ModalDialog } from './ModalDialog.jsx';

const SAMPLE_CSV = `Row,Student Name,UID,Registration Form,10th,12th,Aadhar - Student,Aadhar - Parent,PAN - Student,Sem Marksheet,Status,Extra Note
13,Prakhar Raj,196,FALSE,FALSE,FALSE,FALSE,FALSE,FALSE,FALSE,Submitted,"Status Submitted, lekin D-J sab unchecked hain"
71,Chandreshwar Nath Tripathi,121,TRUE,TRUE,TRUE,TRUE,TRUE,,FALSE,In Progress,"cell I71 blank hai, checkbox nahi hai"
74,Ishaan Verma,115,TRUE,TRUE,TRUE,TRUE,FALSE,FALSE,FALSE,In Progress,"Aadhar Parent pending"
75,Tanvi Kulkarni,114,TRUE,TRUE,TRUE,TRUE,TRUE,TRUE,TRUE,Verified,""`;

export function ImportModal({ open, onClose, onImported }) {
  const [csvText, setCsvText] = useState('');
  const [mode, setMode] = useState('upsert');
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState('');

  const textId = useId();
  const fileId = useId();

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setPreview(null);
    setError('');
  };

  const handlePreview = async () => {
    setLoadingPreview(true);
    setError('');
    try {
      const res = await previewCsvImport(csvText);
      setPreview(res);
    } catch (err) {
      setError(err.message);
      setPreview(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCommit = async () => {
    setCommitting(true);
    setError('');
    try {
      const res = await commitCsvImport(csvText, mode);
      onImported(res);
      setCsvText('');
      setPreview(null);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Import Spreadsheet (CSV / TSV)"
      subtitle="Paste exported rows from Google Sheets or Notion. Blank checkbox cells and status mismatches are flagged automatically."
      footer={
        <>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setCsvText(SAMPLE_CSV);
              setPreview(null);
              setError('');
            }}
          >
            Load Sample Sheet
          </button>
          <button
            type="button"
            className="btn"
            disabled={loadingPreview || !csvText.trim()}
            onClick={handlePreview}
          >
            {loadingPreview ? 'Scanning...' : 'Preview Anomalies'}
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={committing || !csvText.trim()}
            onClick={handleCommit}
          >
            {committing ? 'Importing...' : 'Import into Ledger'}
          </button>
        </>
      }
    >
      {error ? (
        <div className="banner banner--error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="form-grid">
        <div className="field">
          <label htmlFor={fileId}>Upload CSV or TSV file</label>
          <input id={fileId} type="file" accept=".csv,.tsv,.txt" onChange={handleFileChange} />
        </div>

        <fieldset className="checkbox-fieldset">
          <legend>Import Behavior</legend>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <label className="checkbox-row">
              <input
                type="radio"
                name="import-mode"
                value="upsert"
                checked={mode === 'upsert'}
                onChange={() => setMode('upsert')}
              />
              <span>Merge / Update by UID</span>
            </label>
            <label className="checkbox-row">
              <input
                type="radio"
                name="import-mode"
                value="replace"
                checked={mode === 'replace'}
                onChange={() => setMode('replace')}
              />
              <span>Replace existing ledger</span>
            </label>
          </div>
        </fieldset>
      </div>

      <div className="field">
        <label htmlFor={textId}>CSV / Tab-Separated Rows</label>
        <span className="field-hint">
          Expected columns: Row, Student Name, UID, Registration Form, 10th, 12th, Aadhar - Student, Aadhar - Parent, PAN - Student, Status, Extra Note
        </span>
        <textarea
          id={textId}
          rows={7}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            setPreview(null);
          }}
          placeholder="Paste CSV or spreadsheet cells here..."
          style={{ fontFamily: 'var(--mono)', fontSize: '0.8rem', minBlockSize: '150px' }}
        />
      </div>

      {preview ? (
        <section className="panel-box" aria-label="Import anomaly preview">
          <h2>
            Preview: {preview.summary.total} rows · {preview.summary.flaggedMismatches} discrepancy flag(s) ·{' '}
            {preview.summary.blankCellCount} blank cell(s)
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {preview.records.map((rec) => (
              <div key={rec.uid} className="proof-card">
                <div className="proof-card-top">
                  <span>
                    <strong>{rec.studentName}</strong> <span className="mono">(UID {rec.uid})</span>
                  </span>
                  <span
                    className={`status-badge ${
                      rec.audit.hasMismatch ? 'status-badge--danger' : 'status-badge--ok'
                    }`}
                  >
                    {rec.audit.hasMismatch ? 'Flagged' : rec.status}
                  </span>
                </div>
                {rec.audit.anomalies.length > 0 ? (
                  <ul className="anomaly-list">
                    {rec.audit.anomalies.map((a, i) => (
                      <li key={i} className="anomaly-item">
                        {a.message}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="student-sub">No spreadsheet discrepancies detected.</span>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </ModalDialog>
  );
}
