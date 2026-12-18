import { useId, useState } from 'react';
import { createStudent } from '../api.js';
import { ModalDialog } from './ModalDialog.jsx';

export function AddStudentModal({ open, onClose, columns, onCreated }) {
  const [uid, setUid] = useState('');
  const [rowNumber, setRowNumber] = useState('');
  const [studentName, setStudentName] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('Not Started');
  const [extraNote, setExtraNote] = useState('');
  const [documents, setDocuments] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const uidId = useId();
  const rowId = useId();
  const nameId = useId();
  const emailId = useId();
  const statusId = useId();
  const noteId = useId();

  const resetForm = () => {
    setUid('');
    setRowNumber('');
    setStudentName('');
    setEmail('');
    setStatus('Not Started');
    setExtraNote('');
    setDocuments({});
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const parsedRow = rowNumber.trim() ? Number.parseInt(rowNumber.trim(), 10) : null;
      const res = await createStudent({
        uid: uid.trim(),
        rowNumber: Number.isNaN(parsedRow) ? null : parsedRow,
        studentName: studentName.trim(),
        email: email.trim(),
        status,
        extraNote: extraNote.trim(),
        documents,
      });
      onCreated(res.record);
      resetForm();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        setError('');
        onClose();
      }}
      title="Add Student Record"
      subtitle="Add a single student entry to the document verification ledger."
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="add-student-form"
            className="btn btn--primary"
            disabled={submitting}
          >
            {submitting ? 'Adding...' : 'Add Student'}
          </button>
        </>
      }
    >
      {error ? (
        <div className="banner banner--error" role="alert">
          {error}
        </div>
      ) : null}

      <form id="add-student-form" onSubmit={handleSubmit} className="stack-form">
        <div className="form-grid">
          <div className="field">
            <label htmlFor={nameId}>Student Name *</label>
            <input
              id={nameId}
              name="studentName"
              type="text"
              required
              minLength={2}
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="e.g. Rohan Deshmukh"
              data-autofocus="true"
            />
            <div className="error-msg">Enter the student's full name (at least 2 characters).</div>
          </div>

          <div className="field">
            <label htmlFor={uidId}>UID *</label>
            <input
              id={uidId}
              name="uid"
              type="text"
              required
              inputMode="numeric"
              value={uid}
              onChange={(e) => setUid(e.target.value)}
              placeholder="e.g. 214"
              autocorrect="off"
              autocapitalize="none"
              spellCheck={false}
            />
            <div className="error-msg">Enter a unique student UID.</div>
          </div>

          <div className="field">
            <label htmlFor={rowId}>Sheet Row #</label>
            <input
              id={rowId}
              name="rowNumber"
              type="text"
              inputMode="numeric"
              pattern="\d*"
              value={rowNumber}
              onChange={(e) => setRowNumber(e.target.value)}
              placeholder="Optional, e.g. 76"
            />
          </div>

          <div className="field">
            <label htmlFor={emailId}>Email</label>
            <input
              id={emailId}
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rohan.214@campus.edu.in"
              autocomplete="email"
            />
            <div className="error-msg">Enter a valid email address.</div>
          </div>
        </div>

        <div className="field">
          <label htmlFor={statusId}>Initial Status</label>
          <select id={statusId} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="Not Started">Not Started</option>
            <option value="In Progress">In Progress</option>
            <option value="Submitted">Submitted</option>
            <option value="Verified">Verified</option>
            <option value="Discrepancy">Discrepancy</option>
          </select>
        </div>

        <fieldset className="checkbox-fieldset">
          <legend>Submitted Documents</legend>
          <div className="checkbox-grid">
            {columns.map((col) => {
              const id = `add-doc-${col.key}`;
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
                  <label htmlFor={id}>{col.fullName}</label>
                </div>
              );
            })}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor={noteId}>Extra Note</label>
          <textarea
            id={noteId}
            value={extraNote}
            onChange={(e) => setExtraNote(e.target.value)}
            placeholder="Optional coordinator remarks"
          />
        </div>
      </form>
    </ModalDialog>
  );
}
