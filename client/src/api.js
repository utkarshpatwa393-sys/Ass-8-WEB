const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, options);
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const err = new Error(data?.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.code = data?.code;
    throw err;
  }

  return data;
}

export function fetchStudents({ search = '', filter = 'all' } = {}) {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (filter && filter !== 'all') params.set('filter', filter);
  const qs = params.toString();
  return request(`/api/students${qs ? `?${qs}` : ''}`);
}

export function createStudent(payload) {
  return request('/api/students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateStudent(id, payload) {
  return request(`/api/students/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteStudent(id) {
  return request(`/api/students/${id}`, {
    method: 'DELETE',
  });
}

export function previewCsvImport(csvText) {
  return request('/api/students/import/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csvText }),
  });
}

export function commitCsvImport(csvText, mode = 'upsert') {
  return request('/api/students/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csvText, mode }),
  });
}

export function verifyProofFile(studentId, docKey, file) {
  const formData = new FormData();
  formData.append('docKey', docKey);
  formData.append('file', file);
  return request(`/api/students/${studentId}/verify-proof`, {
    method: 'POST',
    body: formData,
  });
}

export function updateProofDecision(studentId, proofId, decision) {
  return request(`/api/students/${studentId}/proofs/${proofId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision }),
  });
}

export function fetchAuditStatus() {
  return request('/api/audit/status');
}

export function runBatchAiAudit() {
  return request('/api/audit/analyze', {
    method: 'POST',
  });
}

export function applyAiRecommendation(uid) {
  return request('/api/audit/apply-status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid }),
  });
}
