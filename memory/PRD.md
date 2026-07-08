# PermitIQ — AI-Assisted Municipal Permit Compliance Review Platform

## Original Problem Statement
Deterministic, human-in-the-loop compliance review platform for Canadian municipal building/engineering permit submissions (2D drawings, BIM/openBIM, permit forms, specs). Combines deterministic rules, OCR/PDF extraction, IFC parsing, LLM-assisted interpretation, and mandatory human reviewer validation. Decision-support tool — never autonomous approval. Four-outcome findings: Pass / Fail / Info Not Available / Uncertain.

## User Choices (from ask_human)
- Scope: Full platform demo (intake → extraction → classification → findings → reviewer dashboard → applicant portal → audit → export) + auto-email status notifications (MOCKED — logged to DB, no real provider yet)
- LLM: Claude Sonnet 4.5 (claude-sonnet-4-5-20250929) via Emergent LLM key
- Auth: JWT email/password, roles admin/reviewer/applicant
- Seed jurisdictions: Generic NBC/OBC, Toronto, Vancouver, Whitehorse YT, Whitby ON (34 seed rules)
- File handling: PDF text/title-block extraction (pdfplumber), full IFC parsing (ifcopenshell), DWG mocked (queued_workstation)

## Architecture
- Backend FastAPI (/app/backend): server.py (entry), auth.py (JWT+bcrypt+lockout), core.py (all business endpoints), rules_engine.py (Part3/9 classification + deterministic evaluation), extraction.py (PDF/IFC/DWG), llm_service.py (Claude), reports.py (reportlab PDF + openpyxl Excel), seed.py (users, 34 rules), db.py
- Frontend React (/app/frontend/src): pages Login/Register/Dashboard/Intake(3-step wizard)/ProjectDetail(applicant portal, 4 tabs)/ReviewWorkspace(split-pane)/AdminRules; components Layout (notifications dropdown, EN/FR toggle mock), StatusBadge
- MongoDB collections: users, projects, documents, findings (run-versioned, active flag), rules, audit_logs, comments, notifications, email_log, login_attempts
- File storage: local /app/backend/uploads (object storage deferred)

## Implemented (2026-02, first finish)
- JWT auth + roles + brute-force lockout + seeded demo accounts (see /app/memory/test_credentials.md)
- Project intake wizard w/ municipality, permit stream, building/site data
- Upload PDF/IFC/DWG → auto-extraction (title block: owner/designer/rev/scale; numeric fields; IFC schema/storeys/walls/doors/windows + height from elevations)
- Classification: NBC Part 3 vs Part 9 with confidence, factors, missing-evidence & conflict detection → uncertain routing
- Deterministic engine: numeric (lte/gte/eq), doc_required, interpretive checks; cross-source evidence conflict → uncertain; missing field → info_missing
- Claude Sonnet 4.5: explanations for uncertain findings (batch, JSON) + reviewer AI briefing endpoint
- Reviewer split-pane workspace: blueprint evidence overlay (POC visualization), finding cards w/ confidence, accept/override (mandatory rationale), comment threads, classification confirm, decision (recommend/revisions/reject; approve blocked while uncertain pending)
- Applicant portal: issue checklist w/ respond, resubmission (revision bump, re-run checks, audit preserved), email log tab
- Audit trail per project; notifications in-app; email MOCKED to email_log
- PDF + Excel compliance report export
- Admin rule library: filter by jurisdiction, publish rule, toggle active (versioned)
- Testing: iteration_1 — 32/32 backend PASS, frontend ~95%, no critical issues

## Mocks / Known Limits
- EMAIL DELIVERY MOCKED (email_log collection); DWG CV analysis MOCKED; evidence overlay positions are POC visualization; FR toggle is framework mock (header labels only)
- CORS "*" + credentials, secure=False cookies → fine for preview, tighten for production

## Code Quality Pass (2026-02, post-review)
- rules_engine.py: classify_building & evaluate_rules split into small helpers (complexity < 10 each); dispatch pattern for check types
- extraction.py: _match_fields/_read_pdf_text/_ifc_counts/_numeric_fields_from_ifc helpers; reports.py: PDF builder split into section helpers
- Type hints added to seed.py/server.py signatures
- Frontend components extracted: components/review/{FindingCard,ClassificationPanel,EvidenceViewer}.jsx, components/project/{DocumentsTab,ChecklistTab}.jsx, components/rules/RuleFormDialog.jsx; Intake steps as sub-components
- Fixed array-index React keys (evidence, factors); AuthContext value memoized with useMemo
- Code review false positives (documented, not changed): `is` comparisons were the English word inside strings; Login.jsx "secrets" are public POC demo credentials (commented as such)
- Verified: 32/32 backend tests pass post-refactor; UI renders identically

## Backlog
- P0: Real email provider (Resend/SendGrid — needs user API key)
- P1: Real PDF page rendering in viewer w/ true evidence coordinates; OCR for scanned PDFs (image-based)
- P1: Full FR i18n; knowledge-graph clause mapping; vector search over code corpus
- P2: BCF/IDS export, IFC property-set (Pset) checks, reviewer analytics (override rates, turnaround), e-permitting API integration, object storage migration
- P2: Pagination, production security hardening (secure cookies, explicit CORS origins)
