import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../src/index.js';
import { StudentRecord } from '../src/models/StudentRecord.js';
import { evaluateRecord } from '../src/services/auditRules.js';
import { parseSheetText } from '../src/services/csvImport.js';

describe('auditRules', () => {
  it('flags Submitted records when all checkboxes are unchecked', () => {
    const res = evaluateRecord({
      uid: '196',
      studentName: 'Prakhar Raj',
      status: 'Submitted',
      documents: {
        regForm: false,
        tenth: false,
        twelfth: false,
        aadharStudent: false,
        aadharParent: false,
        panStudent: false,
        semMarksheet: false,
      },
      cellIssues: [],
      proofs: [],
    });

    assert.equal(res.audit.hasMismatch, true);
    assert.equal(res.audit.auditState, 'mismatch');
    assert.equal(res.audit.anomalies[0].code, 'status_zero_docs');
  });

  it('marks record complete when all 6 required documents are checked and status is Verified', () => {
    const res = evaluateRecord({
      uid: '201',
      studentName: 'Aditya Sharma',
      status: 'Verified',
      documents: {
        regForm: true,
        tenth: true,
        twelfth: true,
        aadharStudent: true,
        aadharParent: true,
        panStudent: true,
        semMarksheet: false,
      },
      cellIssues: [],
      proofs: [],
    });

    assert.equal(res.audit.hasMismatch, false);
    assert.equal(res.audit.auditState, 'complete');
    assert.equal(res.audit.checkedRequiredCount, 6);
  });
});

describe('csvImport', () => {
  it('parses CSV rows and records blank checkbox cell references', () => {
    const csv = [
      'Row,Student Name,UID,Registration Form,10th,12th,Aadhar - Student,Aadhar - Parent,PAN - Student,Sem Marksheet,Status,Extra Note',
      '71,Chandreshwar Nath Tripathi,121,TRUE,TRUE,TRUE,TRUE,TRUE,,FALSE,In Progress,"cell I71 blank hai"',
      '13,Prakhar Raj,196,FALSE,FALSE,FALSE,FALSE,FALSE,FALSE,FALSE,Submitted,"mismatch"',
    ].join('\n');

    const rows = parseSheetText(csv);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].cellIssues.length, 1);
    assert.equal(rows[0].cellIssues[0].cellRef, 'I71');
    assert.equal(rows[0].cellIssues[0].docKey, 'panStudent');

    const secondEval = evaluateRecord(rows[1]);
    assert.equal(secondEval.audit.hasMismatch, true);
  });

  it('throws clear error when required headers are missing', () => {
    assert.throws(() => parseSheetText('ColA,ColB\n1,2'), /Missing required columns/);
  });
});

describe('HTTP API integration with MongoDB', () => {
  const testDbUri = 'mongodb://127.0.0.1:27017/docledger_test';
  let server;
  let baseUrl;

  before(async () => {
    await mongoose.connect(testDbUri);
    await StudentRecord.deleteMany({});
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await StudentRecord.deleteMany({});
    await mongoose.disconnect();
  });

  it('creates, updates, imports, and deletes student records', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.dbState, 'connected');

    const createRes = await fetch(`${baseUrl}/api/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: '301',
        rowNumber: 10,
        studentName: 'Kabir Mehta',
        status: 'Submitted',
        documents: { regForm: false },
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.record.audit.hasMismatch, true);

    const patchRes = await fetch(`${baseUrl}/api/students/${created.record._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'Verified',
        documents: {
          regForm: true,
          tenth: true,
          twelfth: true,
          aadharStudent: true,
          aadharParent: true,
          panStudent: true,
        },
      }),
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.record.audit.auditState, 'complete');
    assert.equal(patched.record.audit.hasMismatch, false);

    const deleteRes = await fetch(`${baseUrl}/api/students/${created.record._id}`, {
      method: 'DELETE',
    });
    assert.equal(deleteRes.status, 200);
  });

  it('previews and imports CSV rows via endpoints', async () => {
    const csvText = [
      'Row,Student Name,UID,Registration Form,10th,12th,Aadhar - Student,Aadhar - Parent,PAN - Student,Status',
      '4,Molly Arora,207,TRUE,TRUE,FALSE,TRUE,TRUE,FALSE,In Progress',
    ].join('\n');

    const prevRes = await fetch(`${baseUrl}/api/students/import/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText }),
    });
    assert.equal(prevRes.status, 200);
    const prev = await prevRes.json();
    assert.equal(prev.summary.total, 1);

    const impRes = await fetch(`${baseUrl}/api/students/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText, mode: 'replace' }),
    });
    assert.equal(impRes.status, 201);
    const imported = await impRes.json();
    assert.equal(imported.importedCount, 1);
  });
});
