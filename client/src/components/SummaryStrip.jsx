export function SummaryStrip({ summary }) {
  return (
    <section aria-label="Cohort summary" className="summary-strip">
      <div className="summary-cell">
        <div className="summary-label">Total Students</div>
        <div className="summary-value">{summary.total}</div>
        <div className="summary-hint">{summary.notStarted} not started</div>
      </div>
      <div className="summary-cell">
        <div className="summary-label">Verified Complete</div>
        <div className="summary-value summary-value--ok">{summary.complete}</div>
        <div className="summary-hint">All 6 required docs checked</div>
      </div>
      <div className="summary-cell">
        <div className="summary-label">Pending Documents</div>
        <div className="summary-value summary-value--warn">{summary.incomplete}</div>
        <div className="summary-hint">Missing 1 to 5 documents</div>
      </div>
      <div className="summary-cell">
        <div className="summary-label">Flagged Mismatches</div>
        <div className="summary-value summary-value--danger">{summary.flaggedMismatches}</div>
        <div className="summary-hint">{summary.blankCellCount} blank cell issue(s)</div>
      </div>
    </section>
  );
}
