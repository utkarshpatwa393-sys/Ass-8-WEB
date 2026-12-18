import { useCallback, useEffect, useState } from 'react';
import { fetchAuditStatus, fetchStudents, updateStudent } from './api.js';
import { AddStudentModal } from './components/AddStudentModal.jsx';
import { AuditModal } from './components/AuditModal.jsx';
import { FilterToolbar } from './components/FilterToolbar.jsx';
import { ImportModal } from './components/ImportModal.jsx';
import { LedgerTable } from './components/LedgerTable.jsx';
import { StudentDrawer } from './components/StudentDrawer.jsx';
import { SummaryStrip } from './components/SummaryStrip.jsx';

const EMPTY_SUMMARY = {
  total: 0,
  complete: 0,
  incomplete: 0,
  notStarted: 0,
  flaggedMismatches: 0,
  blankCellCount: 0,
};

function recomputeSummary(records) {
  let complete = 0;
  let incomplete = 0;
  let notStarted = 0;
  let flaggedMismatches = 0;
  let blankCellCount = 0;

  for (const r of records) {
    if (r.audit.hasMismatch) flaggedMismatches += 1;
    if (r.audit.auditState === 'complete') complete += 1;
    else if (r.audit.auditState === 'not_started') notStarted += 1;
    else incomplete += 1;
    blankCellCount += Array.isArray(r.cellIssues) ? r.cellIssues.length : 0;
  }

  return {
    total: records.length,
    complete,
    incomplete,
    notStarted,
    flaggedMismatches,
    blankCellCount,
  };
}

export default function App() {
  const [records, setRecords] = useState([]);
  const [columns, setColumns] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [togglingKey, setTogglingKey] = useState('');
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ledger, auditStatus] = await Promise.all([
        fetchStudents({ search: searchQuery, filter: activeFilter }),
        fetchAuditStatus(),
      ]);
      setRecords(ledger.records);
      setColumns(ledger.columns);
      setSummary(ledger.summary);
      setGeminiConfigured(Boolean(auditStatus.geminiConfigured));
    } catch (err) {
      setError(err.message || 'Unable to load cohort records.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, activeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleToggleDocument = async (record, docKey) => {
    const nextValue = !record.documents?.[docKey];
    const key = `${record._id}:${docKey}`;
    setTogglingKey(key);
    setError('');
    try {
      const res = await updateStudent(record._id, {
        documents: { [docKey]: nextValue },
      });
      setRecords((prev) => {
        const next = prev.map((r) => (r._id === res.record._id ? res.record : r));
        if (activeFilter === 'all' && !searchQuery.trim()) {
          setSummary(recomputeSummary(next));
        }
        return next;
      });
      if (activeFilter !== 'all' || searchQuery.trim()) {
        loadData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingKey('');
    }
  };

  const handleRecordUpdated = (updatedRecord) => {
    setRecords((prev) => {
      const next = prev.map((r) => (r._id === updatedRecord._id ? updatedRecord : r));
      if (activeFilter === 'all' && !searchQuery.trim()) {
        setSummary(recomputeSummary(next));
      }
      return next;
    });
    if (activeFilter !== 'all' || searchQuery.trim()) {
      loadData();
    }
  };

  const handleRecordDeleted = (deletedId) => {
    setRecords((prev) => prev.filter((r) => r._id !== deletedId));
    loadData();
  };

  const selectedStudent = records.find((r) => r._id === selectedStudentId) || null;

  return (
    <>
      <a href="#ledger-main" className="skip-link visually-hidden">
        Skip to student ledger
      </a>

      <div className="app-shell">
        <header className="topbar">
          <div className="brand-block">
            <h1>DocLedger</h1>
            <p className="brand-subtitle">
              Cohort document verification and spreadsheet discrepancy audit
            </p>
          </div>
          <div className="topbar-meta">
            <span className={`env-pill ${geminiConfigured ? 'env-pill--ready' : 'env-pill--warn'}`}>
              {geminiConfigured ? 'Gemini API Ready' : 'Gemini Key Missing'}
            </span>
          </div>
        </header>

        <main id="ledger-main" tabIndex={-1}>
          <SummaryStrip summary={summary} />

          {error ? (
            <div className="banner banner--error" role="alert">
              <span>{error}</span>
              <button type="button" className="btn btn--sm" onClick={loadData}>
                Retry
              </button>
            </div>
          ) : null}

          <FilterToolbar
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenImport={() => setImportOpen(true)}
            onOpenAudit={() => setAuditOpen(true)}
            onOpenAdd={() => setAddOpen(true)}
            summary={summary}
          />

          <LedgerTable
            records={records}
            columns={columns}
            loading={loading}
            togglingKey={togglingKey}
            onToggleDocument={handleToggleDocument}
            onSelectStudent={(rec) => setSelectedStudentId(rec._id)}
            onResetFilters={() => {
              setActiveFilter('all');
              setSearchQuery('');
            }}
            hasActiveFilters={activeFilter !== 'all' || Boolean(searchQuery.trim())}
          />
        </main>
      </div>

      <StudentDrawer
        student={selectedStudent}
        columns={columns}
        geminiConfigured={geminiConfigured}
        onClose={() => setSelectedStudentId(null)}
        onRecordUpdated={handleRecordUpdated}
        onRecordDeleted={handleRecordDeleted}
      />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          setActiveFilter('all');
          setSearchQuery('');
          loadData();
        }}
      />

      <AuditModal
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        records={records}
        geminiConfigured={geminiConfigured}
        onAuditCompleted={(updatedRecords) => {
          setRecords(updatedRecords);
          setSummary(recomputeSummary(updatedRecords));
        }}
        onRecordUpdated={handleRecordUpdated}
      />

      <AddStudentModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        columns={columns}
        onCreated={() => {
          loadData();
        }}
      />
    </>
  );
}
