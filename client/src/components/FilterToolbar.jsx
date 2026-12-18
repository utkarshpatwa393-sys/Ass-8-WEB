const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'mismatch', label: 'Flagged Mismatches' },
  { id: 'missing', label: 'Missing Docs' },
  { id: 'complete', label: 'Complete' },
  { id: 'not_started', label: 'Not Started' },
];

export function FilterToolbar({
  activeFilter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  onOpenImport,
  onOpenAudit,
  onOpenAdd,
  summary,
}) {
  const countFor = (id) => {
    if (id === 'all') return summary.total;
    if (id === 'mismatch') return summary.flaggedMismatches;
    if (id === 'complete') return summary.complete;
    if (id === 'not_started') return summary.notStarted;
    return null;
  };

  return (
    <div className="toolbar">
      <div className="filter-tabs" role="group" aria-label="Filter student records">
        {FILTERS.map((f) => {
          const count = countFor(f.id);
          return (
            <button
              key={f.id}
              type="button"
              className="filter-tab"
              aria-pressed={activeFilter === f.id}
              onClick={() => onFilterChange(f.id)}
            >
              {f.label}
              {count !== null ? ` (${count})` : ''}
            </button>
          );
        })}
      </div>

      <div className="toolbar-controls">
        <search>
          <form
            className="search-form"
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <label htmlFor="ledger-search" className="visually-hidden">
              Search students by name, UID, or note
            </label>
            <input
              id="ledger-search"
              type="search"
              className="search-input"
              placeholder="Search name, UID, or note..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              autocorrect="off"
              autocapitalize="none"
              spellCheck={false}
            />
          </form>
        </search>

        <button type="button" className="btn" onClick={onOpenImport}>
          Import CSV
        </button>
        <button type="button" className="btn" onClick={onOpenAudit}>
          AI Audit
        </button>
        <button type="button" className="btn btn--primary" onClick={onOpenAdd}>
          Add Student
        </button>
      </div>
    </div>
  );
}
