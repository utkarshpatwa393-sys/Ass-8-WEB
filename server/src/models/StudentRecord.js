import mongoose from 'mongoose';
import { VALID_STATUSES } from '../config.js';

const cellIssueSchema = new mongoose.Schema(
  {
    docKey: { type: String, required: true },
    cellRef: { type: String, default: '' },
    issueType: {
      type: String,
      enum: ['blank_checkbox', 'invalid_value', 'note_conflict'],
      default: 'blank_checkbox',
    },
    message: { type: String, required: true },
  },
  { _id: false }
);

const proofVerificationSchema = new mongoose.Schema(
  {
    docKey: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
    aiAnalysis: {
      detectedType: { type: String, default: '' },
      matchesSlot: { type: Boolean, default: false },
      extractedName: { type: String, default: '' },
      nameMatch: { type: Boolean, default: false },
      docIdentifierHint: { type: String, default: '' },
      legibility: {
        type: String,
        enum: ['clear', 'partial', 'unreadable'],
        default: 'clear',
      },
      confidence: { type: Number, min: 0, max: 1, default: 0 },
      summary: { type: String, default: '' },
      flags: { type: [String], default: [] },
    },
    decision: {
      type: String,
      enum: ['pending', 'accepted', 'rejected'],
      default: 'pending',
    },
  },
  { _id: true }
);

const studentRecordSchema = new mongoose.Schema(
  {
    uid: { type: String, required: true, unique: true, trim: true },
    rowNumber: { type: Number, default: null },
    studentName: { type: String, required: true, trim: true },
    email: { type: String, default: '', trim: true },
    cohort: { type: String, default: 'B.Tech CSE 2026', trim: true },
    status: {
      type: String,
      enum: VALID_STATUSES,
      default: 'Not Started',
    },
    documents: {
      regForm: { type: Boolean, default: false },
      tenth: { type: Boolean, default: false },
      twelfth: { type: Boolean, default: false },
      aadharStudent: { type: Boolean, default: false },
      aadharParent: { type: Boolean, default: false },
      panStudent: { type: Boolean, default: false },
      semMarksheet: { type: Boolean, default: false },
    },
    cellIssues: { type: [cellIssueSchema], default: [] },
    extraNote: { type: String, default: '', trim: true },
    proofs: { type: [proofVerificationSchema], default: [] },
    aiTriage: {
      lastAnalyzedAt: { type: Date, default: null },
      recommendedStatus: { type: String, default: '' },
      inferredCheckedDocs: { type: [String], default: [] },
      inferredMissingDocs: { type: [String], default: [] },
      summary: { type: String, default: '' },
      followUpMessage: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

studentRecordSchema.index({ status: 1 });
studentRecordSchema.index({ rowNumber: 1 });

export const StudentRecord = mongoose.model('StudentRecord', studentRecordSchema);
