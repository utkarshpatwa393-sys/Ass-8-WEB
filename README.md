# DocLedger

Cohort document verification and spreadsheet discrepancy tracker built with React, Express, MongoDB, and the Gemini API.

## Problem Statement

Academic admissions and student onboarding coordinators typically track required documents (Registration Form, 10th/12th marksheets, Student/Parent Aadhar, Student PAN, semester marksheets) inside shared spreadsheets or Notion tables. Over 80–100+ student rows, manual tracking breaks down in predictable ways:

- Rows get marked `Submitted` or `Verified` while every document checkbox (`D–J`) is still unchecked.
- Individual spreadsheet cells lose their checkbox control and remain blank (e.g., missing cell `I71` for PAN).
- Coordinators fall back to mixed English/Hinglish remarks (`"sirf Registration form checked"`, `"cell I71 blank hai"`) that cannot be filtered or audited.
- Verifying whether an uploaded PDF or photo actually matches the student and requested document slot requires opening files one by one.

DocLedger replaces brittle spreadsheet tracking with a structured ledger, automatic mismatch rules, CSV/TSV anomaly previews, and Gemini-powered document & note auditing.

## Startup Inspiration & Open-Source Reference

- **Startup inspiration:** [Unsiloed AI](https://www.unsiloed.ai/) (YC Fall 2025, founded by Aman Mishra and Adnan Abbas), which raised a **$7.5M seed round led by Felicis in November 2026** to convert messy enterprise documents into structured JSON with verification metadata instead of ungrounded LLM text.
  - **Target audience:** Operations, compliance, and admissions teams handling unstructured PDFs, scans, and spreadsheet tracking workflows (adapted here to university/bootcamp cohort document verification).
  - **Business model:** Managed API & usage-based SaaS for automated document parsing and verification workflows, competing on schema reliability and auditability over raw DIY OCR scripts.
- **Open-source reference & license:** Inspired by schema-driven document ingestion pipelines such as [`docling-project/docling`](https://github.com/docling-project/docling) (MIT License) and [`Unstructured-IO/unstructured`](https://github.com/Unstructured-IO/unstructured) (Apache-2.0 License). This project is licensed under the **MIT License** (see [`LICENSE`](./LICENSE)).

## Features

- **Document Ledger Table:** Sortable, filterable cohort table with inline toggles for Registration Form, 10th, 12th, Aadhar (Student), Aadhar (Parent), PAN (Student), and Semester Marksheet.
- **Automatic Discrepancy Detection:** Flags `Submitted`/`Verified` status conflicts against unchecked boxes, `Not Started` rows that already have checked docs, and blank spreadsheet cells imported from CSV/TSV.
- **CSV / TSV Import with Pre-Save Preview:** Paste or upload sheet exports from Google Sheets or Notion and inspect detected row anomalies before writing to MongoDB.
- **Gemini Proof Verifier:** Upload a PDF, JPG, PNG, or WebP document for a specific slot. Gemini (`gemini-4-hydrogen` via `@google/genai` Interactions API) extracts document type, holder name alignment, masked ID hint, legibility, and confidence score against a strict JSON schema.
- **Gemini Note Triage & Follow-up Drafter:** Parses freeform/Hinglish coordinator remarks (`"sirf Registration form checked"`, `"sem marksheet"`) into recommended status updates and copyable missing-document reminders.

## Tech Stack

- **Frontend:** React 19, Vite 8, plain CSS (native `<dialog>`, `:user-invalid`, semantic `<table>`)
- **Backend:** Node.js, Express 5, Multer, `csv-parse`, Zod
- **Database:** MongoDB with Mongoose
- **AI:** `@google/genai` (`gemini-4-hydrogen` using `ai.interactions.create` + JSON schema `response_format`)

## Local Setup

Prerequisites: Node.js 20+ and a running MongoDB instance (local `mongod` or MongoDB Atlas URI).

1. Install dependencies for root, server, and client:

   ```bash
   npm run install:all
   ```

2. Configure server environment variables:

   ```bash
   cp server/.env.example server/.env
   ```

   Edit `server/.env`:

   | Variable | Description | Default / Example |
   | --- | --- | --- |
   | `PORT` | Express server port | `4000` |
   | `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/docledger` |
   | `GEMINI_API_KEY` | Google AI Studio API key (required for AI proof scan & note audit) | *(empty)* |
   | `GEMINI_MODEL` | Gemini model ID | `gemini-4-hydrogen` |
   | `CLIENT_ORIGIN` | Allowed CORS origin(s), comma-separated | `http://localhost:5173` |
   | `AUTO_SEED` | Seed 16 sample cohort records when DB is empty | `true` |

3. Optional: Configure `client/.env` if deploying frontend separately from the Express API:

   ```bash
   cp client/.env.example client/.env
   ```

4. Run seed (optional if `AUTO_SEED=true`) and start both dev servers:

   ```bash
   npm run seed
   npm run dev
   ```

   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:4000/api/health`

5. Run tests and production build:

   ```bash
   npm test
   npm run build
   ```

   In production (`NODE_ENV=production`), `npm start` serves the compiled `client/dist` bundle directly from Express alongside `/api/*`.

## Deployment

- **Vercel (Full-Stack Single Project):** The repository includes [vercel.json](./vercel.json) and [api/index.mjs](./api/index.mjs) so importing this repository into Vercel builds `client/dist` and routes `/api/*` to the Express serverless handler on the same domain. Set `MONGODB_URI` (MongoDB Atlas), `GEMINI_API_KEY`, `GEMINI_MODEL`, and `CLIENT_ORIGIN` (`*` or your Vercel domain) in Vercel Environment Variables.
- **Single-service (Render / Railway):** Build command `npm run install:all && npm run build`, start command `npm start`, with `MONGODB_URI`, `GEMINI_API_KEY`, and `CLIENT_ORIGIN`.
- **Split deploy (Vercel + Render):** Deploy `client/` on Vercel with `VITE_API_URL` pointing to your Render Express URL, and set `CLIENT_ORIGIN` on the backend to your Vercel domain.
- **GitHub Repository:** [https://github.com/utkarshpatwa393-sys/Ass-8-WEB](https://github.com/utkarshpatwa393-sys/Ass-8-WEB)
- **Live URL:** [https://ass-8-web.vercel.app](https://ass-8-web.vercel.app)
- **Portfolio Domain:** [https://utkarshpatwa.live](https://utkarshpatwa.live)

## Known Limitations & Future Scope

1. **Proof files are analyzed in memory and not persisted to object storage:** Only the extracted verification metadata, filename, and decision are saved in MongoDB. Persisting the raw document files to S3 or Cloudinary for re-previewing later is planned next.
2. **Single-batch AI audit cap:** Batch note triage processes up to 30 flagged rows per Gemini request to keep latency predictable; larger cohorts should be chunked or run incrementally.
3. **No coordinator authentication yet:** Anyone with access to the deployed URL can edit records. Adding role-based coordinator login (JWT or session auth) is needed before exposing real student data publicly.
