import { useMemo, useState } from 'react';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function statusBadgeClass(status, hasMismatch) {
  if (hasMismatch || status === 'Discrepancy') return 'status-badge status-badge--danger';
  if (status === 'Verified' || status === 'Submitted') return 'status-badge status-badge--ok';
  if (status === 'In Progress') return 'status-badge status-badge--warn';
  return 'status-badge';
}

export function LedgerTable({
  records,
  columns,
  loading,
  togglingKey,
  onToggleDocument,
  onSelectStudent,
  onResetFilters,
  hasActiveFilters,
}) {
  const [sortConfig, setSortConfig] = useState({ key: 'rowNumber', direction: 'ascending' });
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const handleSort = (key, label) => {
    setSortConfig((prev) => {
      const nextDirection =
        prev.key === key && prev.direction === 'ascending' ? 'descending' : 'ascending';
      setSortAnnouncement(`Sorted by ${label}, ${nextDirection}, ${records.length} rows`);
      return { key, direction: nextDirection };
    });
  };

  const sortedRecords = useMemo(() => {
    const copy = [...records];
    const factor = sortConfig.direction === 'ascending' ? 1 : -1;
    copy.sort((a, b) => {
      if (sortConfig.key === 'rowNumber') {
        const ra = a.rowNumber ?? 999999;
        const rb = b.rowNumber ?? 999999;
        return factor * (ra - rb);
      }
      if (sortConfig.key === 'uid') {
        return factor * collator.compare(a.uid, b.uid);
      }
      if (sortConfig.key === 'studentName') {
        return factor * collator.compare(a.studentName, b.studentName);
      }
      if (sortConfig.key === 'status') {
        return factor * collator.compare(a.status, b.status);
      }
      if (sortConfig.key === 'progress') {
        return factor * (a.audit.checkedRequiredCount - b.audit.checkedRequiredCount);
      }
      return 0;
    });
    return copy;
  }, [records, sortConfig]);

  const sortAttr = (key) =>
    sortConfig.key === key ? { 'aria-sort': sortConfig.direction } : {};

  const sortMarker = (key) => {
    if (sortConfig.key !== key) return '↕';
    return sortConfig.direction === 'ascending' ? '↑' : '↓';
  };

  if (loading) {
    return (
      <div className="table-shell empty-state">
        <div className="loading-line" style={{ justifyContent: 'center' }}>
          <progress className="inline-progress" aria-label="Loading student records" />
          <span>Loading cohort document records...</span>
        </div>
      </div>
    );
  }

  if (sortedRecords.length === 0) {
    return (
      <div className="table-shell empty-state">
        <h2>No matching student records</h2>
        <p>
          {hasActiveFilters
            ? 'Adjust the search term or clear active filters to view all cohort entries.'
            : 'Import a CSV sheet or add your first student record to start auditing.'}
        </p>
        {hasActiveFilters ? (
          <button type="button" className="btn" onClick={onResetFilters}>
            Reset filters
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="table-shell">
      <div role="status" className="visually-hidden">
        {sortAnnouncement}
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="ledger-table-caption"
        className="table-wrapper"
      >
        <table className="ledger-table">
          <caption id="ledger-table-caption" className="visually-hidden">
            Cohort student document submission and discrepancy ledger
          </caption>
          <thead>
            <tr>
              <th scope="col" {...sortAttr('studentName')}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort('studentName', 'Student')}
                >
                  <span>Student</span>
                  <span aria-hidden="true" className="sort-indicator">
                    {sortMarker('studentName')}
                  </span>
                </button>
              </th>
              <th scope="col" {...sortAttr('rowNumber')}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort('rowNumber', 'Row')}
                >
                  <span>Row</span>
                  <span aria-hidden="true" className="sort-indicator">
                    {sortMarker('rowNumber')}
                  </span>
                </button>
              </th>
              <th scope="col" {...sortAttr('uid')}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort('uid', 'UID')}
                >
                  <span>UID</span>
                  <span aria-hidden="true" className="sort-indicator">
                    {sortMarker('uid')}
                  </span>
                </button>
              </th>
              <th scope="col" {...sortAttr('status')}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort('status', 'Status')}
                >
                  <span>Status</span>
                  <span aria-hidden="true" className="sort-indicator">
                    {sortMarker('status')}
                  </span>
                </button>
              </th>
              <th scope="col" {...sortAttr('progress')}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort('progress', 'Verified')}
                >
                  <span>Checklist (D–J)</span>
                  <span aria-hidden="true" className="sort-indicator">
                    {sortMarker('progress')}
                  </span>
                </button>
              </th>
              <th scope="col">Anomalies &amp; Notes</th>
              <th scope="col">Inspect</th>
            </tr>
          </thead>
          <tbody>
            {sortedRecords.map((rec) => {
              const blankSet = new Set((rec.cellIssues || []).map((c) => c.docKey));
              return (
                <tr key={rec._id} className={rec.audit.hasMismatch ? 'row--mismatch' : ''}>
                  <th scope="row">
                    <div className="student-cell">
                      <button
                        type="button"
                        className="student-name-btn"
                        onClick={() => onSelectStudent(rec)}
                      >
                        {rec.studentName}
                      </button>
                      <span className="student-sub">
                        {rec.audit.checkedRequiredCount}/{rec.audit.requiredTotal} required
                        {rec.proofs?.length ? ` · ${rec.proofs.length} proof(s)` : ''}
                      </span>
                    </div>
                  </th>
                  <td className="mono">{rec.rowNumber ?? '—'}</td>
                  <td className="mono">{rec.uid}</td>
                  <td>
                    <span className={statusBadgeClass(rec.status, rec.audit.hasMismatch)}>
                      {rec.status}
                    </span>
                  </td>
                  <td>
                    <div className="doc-grid-cell">
                      {columns.map((col) => {
                        const checked = Boolean(rec.documents?.[col.key]);
                        const isBlankIssue = blankSet.has(col.key);
                        const busy = togglingKey === `${rec._id}:${col.key}`;
                        const cls = [
                          'doc-toggle',
                          checked ? 'doc-toggle--checked' : '',
                          !checked && isBlankIssue ? 'doc-toggle--blank' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');

                        return (
                          <button
                            key={col.key}
                            type="button"
                            className={cls}
                            aria-pressed={checked}
                            aria-label={`${col.fullName} for ${rec.studentName}${
                              isBlankIssue ? ' (blank spreadsheet cell)' : ''
                            }`}
                            disabled={busy}
                            onClick={() => onToggleDocument(rec, col.key)}
                          >
                            {col.label}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="note-cell">
                    {rec.audit.anomalies.length > 0 ? (
                      <ul className="anomaly-list">
                        {rec.audit.anomalies.slice(0, 2).map((a, idx) => (
                          <li key={idx} className="anomaly-item">
                            {a.message}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {rec.extraNote ? (
                      <span className="note-text" title={rec.extraNote}>
                        Note: {rec.extraNote}
                      </span>
                    ) : rec.audit.anomalies.length === 0 ? (
                      <span className="student-sub">—</span>
                    ) : null}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => onSelectStudent(rec)}
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
