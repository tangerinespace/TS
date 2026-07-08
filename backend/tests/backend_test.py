"""
PermitIQ backend API test suite (pytest).

Covers:
  - Auth (login, register, /me, invalid password, cookie + Bearer)
  - Applicant project + document upload + submit flow
  - Reviewer findings, comments, override, decision, ai-summary
  - Applicant respond, resubmission
  - Audit trail, email mock log, notifications
  - Reports (pdf/excel), Rules RBAC
"""
import io
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://municipal-permit-ai.preview.emergentagent.com").rstrip("/")

ADMIN = {"email": "admin@permitiq.ca", "password": "Admin123!"}
REVIEWER = {"email": "reviewer@permitiq.ca", "password": "Reviewer123!"}
APPLICANT = {"email": "applicant@permitiq.ca", "password": "Applicant123!"}

SAMPLE_PDF = "/tmp/sample_site_plan.pdf"
SAMPLE_IFC = "/tmp/sample_model.ifc"

# Shared state across tests (single flow)
STATE = {}


def _login(session: requests.Session, creds: dict) -> dict:
    r = session.post(f"{BASE_URL}/api/auth/login", json=creds, timeout=15)
    assert r.status_code == 200, f"login failed for {creds['email']}: {r.status_code} {r.text}"
    data = r.json()
    assert data["email"] == creds["email"].lower()
    return data


# ------------------------ AUTH -------------------------------
class TestAuth:
    def test_login_admin(self):
        s = requests.Session()
        u = _login(s, ADMIN)
        assert u["role"] == "admin"
        # Cookie set
        assert s.cookies.get("access_token"), "access_token cookie not set"
        assert s.cookies.get("refresh_token"), "refresh_token cookie not set"
        STATE["admin_session"] = s
        STATE["admin_user"] = u

    def test_login_reviewer(self):
        s = requests.Session()
        u = _login(s, REVIEWER)
        assert u["role"] == "reviewer"
        STATE["reviewer_session"] = s
        STATE["reviewer_user"] = u

    def test_login_applicant(self):
        s = requests.Session()
        u = _login(s, APPLICANT)
        assert u["role"] == "applicant"
        STATE["applicant_session"] = s
        STATE["applicant_user"] = u

    def test_me_endpoint_with_cookie(self):
        s = STATE["applicant_session"]
        r = s.get(f"{BASE_URL}/api/auth/me", timeout=10)
        assert r.status_code == 200
        assert r.json()["email"] == APPLICANT["email"]

    def test_me_endpoint_with_bearer(self):
        # Login separately to grab token from cookie (JWT is same)
        s = requests.Session()
        _login(s, APPLICANT)
        token = s.cookies.get("access_token")
        assert token
        r = requests.get(f"{BASE_URL}/api/auth/me",
                         headers={"Authorization": f"Bearer {token}"}, timeout=10)
        assert r.status_code == 200
        assert r.json()["email"] == APPLICANT["email"]

    def test_invalid_password_rejected(self):
        r = requests.post(f"{BASE_URL}/api/auth/login",
                          json={"email": ADMIN["email"], "password": "WrongPass!123"},
                          timeout=10)
        assert r.status_code == 401
        assert "Invalid" in r.text or "invalid" in r.text.lower()

    def test_register_new_applicant(self):
        email = f"TEST_new_{uuid.uuid4().hex[:8]}@permitiq.ca"
        r = requests.post(f"{BASE_URL}/api/auth/register", json={
            "email": email, "password": "TestPass123!", "name": "Test Registrant",
            "role": "applicant", "organization": "Test Org"
        }, timeout=15)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["email"] == email.lower()
        assert data["role"] == "applicant"
        STATE["registered_email"] = email


# ------------------------ APPLICANT FLOW ---------------------
class TestApplicantFlow:
    def test_create_project(self):
        s = STATE["applicant_session"]
        payload = {
            "name": "TEST_2Storey_Detached_Toronto",
            "address": "123 Test St, Toronto ON",
            "municipality": "toronto",
            "permit_type": "residential_building",
            "description": "Automated test project — 2-storey detached dwelling",
            "data": {
                "storeys": 2, "height_m": 7.5, "gross_area_m2": 180,
                "front_setback_m": 6.1, "side_setback_m": 1.2, "rear_setback_m": 7.5,
                "occupancy": "C", "num_dwelling_units": 1
            }
        }
        r = s.post(f"{BASE_URL}/api/projects", json=payload, timeout=15)
        assert r.status_code == 200, r.text
        project = r.json()
        assert project["status"] == "draft"
        assert project["municipality"] == "toronto"
        assert project["applicant_id"] == STATE["applicant_user"]["id"]
        STATE["project_id"] = project["id"]

    def test_upload_pdf_document(self):
        s = STATE["applicant_session"]
        pid = STATE["project_id"]
        with open(SAMPLE_PDF, "rb") as f:
            files = {"file": ("sample_site_plan.pdf", f, "application/pdf")}
            data = {"doc_type": "site_plan"}
            r = s.post(f"{BASE_URL}/api/projects/{pid}/documents",
                       files=files, data=data, timeout=30)
        assert r.status_code == 200, r.text
        doc = r.json()
        assert doc["ext"] == "pdf"
        assert doc["doc_type"] == "site_plan"
        assert "extraction" in doc
        ex = doc["extraction"]
        assert ex.get("status") in ("ok", "success", "extracted", "completed"), f"unexpected extraction status: {ex}"
        # title_block or numeric_fields should be present (best effort)
        assert "title_block" in ex or "numeric_fields" in ex
        STATE["pdf_doc_id"] = doc["id"]

    def test_upload_ifc_document(self):
        s = STATE["applicant_session"]
        pid = STATE["project_id"]
        with open(SAMPLE_IFC, "rb") as f:
            files = {"file": ("sample_model.ifc", f, "application/octet-stream")}
            data = {"doc_type": "bim_model"}
            r = s.post(f"{BASE_URL}/api/projects/{pid}/documents",
                       files=files, data=data, timeout=30)
        assert r.status_code == 200, r.text
        doc = r.json()
        assert doc["ext"] == "ifc"
        ex = doc["extraction"]
        assert "storey_count" in ex or "counts" in ex or "ifc" in str(ex).lower(), f"IFC extraction missing counts: {ex}"

    def test_submit_project(self):
        s = STATE["applicant_session"]
        pid = STATE["project_id"]
        # LLM allows up to 90s
        r = s.post(f"{BASE_URL}/api/projects/{pid}/submit", timeout=120)
        assert r.status_code == 200, r.text
        result = r.json()
        assert "classification" in result and "counts" in result
        cls = result["classification"]
        assert cls["part"] in ("part9", "part3")
        # 2-storey, 180m2 -> should classify Part 9
        assert cls["part"] == "part9", f"expected part9, got {cls}"
        assert cls.get("confidence", 0) >= 0.5
        counts = result["counts"]
        # Should have at least a few checks
        assert sum(counts.values()) > 0
        STATE["submit_counts"] = counts
        STATE["classification"] = cls


# ------------------------ REVIEWER FLOW ----------------------
class TestReviewerFlow:
    def test_reviewer_lists_all_projects(self):
        s = STATE["reviewer_session"]
        r = s.get(f"{BASE_URL}/api/projects", timeout=15)
        assert r.status_code == 200
        projects = r.json()
        ids = [p["id"] for p in projects]
        assert STATE["project_id"] in ids

    def test_get_findings(self):
        s = STATE["reviewer_session"]
        pid = STATE["project_id"]
        r = s.get(f"{BASE_URL}/api/projects/{pid}/findings", timeout=15)
        assert r.status_code == 200
        findings = r.json()
        assert len(findings) > 0
        # Save for override test
        STATE["findings"] = findings

    def test_override_without_rationale_returns_400(self):
        s = STATE["reviewer_session"]
        f = STATE["findings"][0]
        r = s.post(f"{BASE_URL}/api/findings/{f['id']}/review",
                   json={"action": "override", "new_status": "pass", "rationale": ""},
                   timeout=10)
        assert r.status_code == 400, r.text

    def test_accept_finding(self):
        s = STATE["reviewer_session"]
        # Find a pass finding to accept
        target = next((f for f in STATE["findings"] if f["status"] == "pass"), STATE["findings"][0])
        r = s.post(f"{BASE_URL}/api/findings/{target['id']}/review",
                   json={"action": "accept"}, timeout=10)
        assert r.status_code == 200, r.text
        assert r.json().get("reviewer_status") == "accepted"

    def test_override_with_rationale_changes_status(self):
        s = STATE["reviewer_session"]
        # Find an uncertain finding to override
        target = next((f for f in STATE["findings"] if f["status"] == "uncertain"), None)
        if not target:
            target = next((f for f in STATE["findings"] if f["status"] == "fail"), STATE["findings"][-1])
        r = s.post(f"{BASE_URL}/api/findings/{target['id']}/review",
                   json={"action": "override", "new_status": "pass",
                         "rationale": "TEST: verified with supplementary drawing package"},
                   timeout=10)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["status"] == "pass"
        assert data["reviewer_status"] == "overridden"
        assert data.get("original_status") is not None
        STATE["overridden_finding_id"] = target["id"]

    def test_add_and_get_comments(self):
        s = STATE["reviewer_session"]
        fid = STATE["findings"][0]["id"]
        r = s.post(f"{BASE_URL}/api/findings/{fid}/comments",
                   json={"text": "TEST: reviewer comment on this finding"}, timeout=10)
        assert r.status_code == 200
        r2 = s.get(f"{BASE_URL}/api/findings/{fid}/comments", timeout=10)
        assert r2.status_code == 200
        comments = r2.json()
        assert len(comments) >= 1
        assert any("TEST" in c["text"] for c in comments)

    def test_confirm_classification(self):
        s = STATE["reviewer_session"]
        pid = STATE["project_id"]
        r = s.post(f"{BASE_URL}/api/projects/{pid}/classification/confirm",
                   json={"part": "part9", "note": "TEST: confirmed by reviewer"}, timeout=10)
        assert r.status_code == 200
        cls = r.json()
        assert cls["status"] == "confirmed"
        assert cls["part"] == "part9"

    def test_approve_blocked_while_uncertain_pending(self):
        s = STATE["reviewer_session"]
        pid = STATE["project_id"]
        # Check if any uncertain findings still pending
        findings = s.get(f"{BASE_URL}/api/projects/{pid}/findings").json()
        pending_uncertain = [f for f in findings if f["status"] == "uncertain"
                             and f.get("reviewer_status", "pending") == "pending"]
        if pending_uncertain:
            r = s.post(f"{BASE_URL}/api/projects/{pid}/decision",
                       json={"action": "approve", "note": "TEST"}, timeout=10)
            assert r.status_code == 400, f"expected block, got {r.status_code}: {r.text}"
            assert "uncertain" in r.text.lower()
        else:
            pytest.skip("No pending uncertain findings — cannot test approve-block")

    def test_request_revision_decision(self):
        s = STATE["reviewer_session"]
        pid = STATE["project_id"]
        r = s.post(f"{BASE_URL}/api/projects/{pid}/decision",
                   json={"action": "request_revision", "note": "TEST: please clarify setbacks"},
                   timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "revisions_requested"

    def test_ai_summary(self):
        s = STATE["reviewer_session"]
        pid = STATE["project_id"]
        r = s.post(f"{BASE_URL}/api/projects/{pid}/ai-summary", timeout=90)
        assert r.status_code == 200, r.text
        summary = r.json().get("summary", "")
        assert isinstance(summary, str) and len(summary.strip()) > 20, f"summary too short: {summary!r}"


# ------------------------ APPLICANT RESPOND + RESUBMIT ---------
class TestApplicantResubmit:
    def test_applicant_responds_to_finding(self):
        s = STATE["applicant_session"]
        fid = STATE["findings"][0]["id"]
        r = s.post(f"{BASE_URL}/api/findings/{fid}/respond",
                   json={"text": "TEST: applicant has updated drawing"}, timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert data.get("applicant_response", {}).get("text", "").startswith("TEST")

    def test_resubmit_bumps_revision(self):
        s = STATE["applicant_session"]
        pid = STATE["project_id"]
        # get current revision
        proj = s.get(f"{BASE_URL}/api/projects/{pid}", timeout=10).json()
        assert proj["status"] == "revisions_requested"
        old_rev = proj.get("revision_number", 1)
        r = s.post(f"{BASE_URL}/api/projects/{pid}/submit", timeout=120)
        assert r.status_code == 200, r.text
        proj2 = s.get(f"{BASE_URL}/api/projects/{pid}", timeout=10).json()
        assert proj2.get("revision_number", 1) > old_rev


# ------------------------ AUDIT / EMAILS / NOTIF ---------------
class TestAuditAndComms:
    def test_audit_trail_has_expected_entries(self):
        s = STATE["reviewer_session"]
        pid = STATE["project_id"]
        r = s.get(f"{BASE_URL}/api/projects/{pid}/audit", timeout=10)
        assert r.status_code == 200
        actions = [a["action"] for a in r.json()]
        expected = ["project_created", "document_uploaded", "submitted", "analysis_completed"]
        for e in expected:
            assert any(e in a for a in actions), f"missing audit action containing '{e}' — got {actions}"

    def test_mocked_emails_recorded(self):
        s = STATE["reviewer_session"]
        pid = STATE["project_id"]
        r = s.get(f"{BASE_URL}/api/projects/{pid}/emails", timeout=10)
        assert r.status_code == 200
        emails = r.json()
        assert len(emails) >= 1
        assert all(e["status"] == "mock_sent" for e in emails)

    def test_reviewer_notifications(self):
        s = STATE["reviewer_session"]
        r = s.get(f"{BASE_URL}/api/notifications", timeout=10)
        assert r.status_code == 200
        notifs = r.json()
        assert isinstance(notifs, list)
        # After submit, reviewer should have at least one
        assert len(notifs) >= 1
        # Mark first as read
        r2 = s.post(f"{BASE_URL}/api/notifications/{notifs[0]['id']}/read", timeout=10)
        assert r2.status_code == 200


# ------------------------ REPORTS -----------------------------
class TestReports:
    def test_pdf_export(self):
        s = STATE["reviewer_session"]
        pid = STATE["project_id"]
        r = s.get(f"{BASE_URL}/api/projects/{pid}/report/pdf", timeout=30)
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert r.content[:4] == b"%PDF"

    def test_excel_export(self):
        s = STATE["reviewer_session"]
        pid = STATE["project_id"]
        r = s.get(f"{BASE_URL}/api/projects/{pid}/report/excel", timeout=30)
        assert r.status_code == 200
        assert "spreadsheetml" in r.headers.get("content-type", "")
        # xlsx = zip magic PK
        assert r.content[:2] == b"PK"


# ------------------------ RULES LIBRARY -----------------------
class TestRules:
    def test_list_rules(self):
        s = STATE["reviewer_session"]
        r = s.get(f"{BASE_URL}/api/rules", timeout=10)
        assert r.status_code == 200
        rules = r.json()
        assert len(rules) >= 30, f"expected ~34 rules, got {len(rules)}"
        STATE["a_rule_id"] = rules[0]["id"]

    def test_applicant_forbidden_post_rule(self):
        s = STATE["applicant_session"]
        r = s.post(f"{BASE_URL}/api/rules", json={
            "rule_id": "TEST_R1", "municipality": "generic", "category": "test",
            "clause_ref": "T.1", "title": "Test", "description": "t",
            "check": {}, "severity": "minor", "source": "test"
        }, timeout=10)
        assert r.status_code == 403

    def test_reviewer_forbidden_post_rule(self):
        s = STATE["reviewer_session"]
        r = s.post(f"{BASE_URL}/api/rules", json={
            "rule_id": "TEST_R2", "municipality": "generic", "category": "test",
            "clause_ref": "T.2", "title": "Test", "description": "t",
            "check": {}, "severity": "minor", "source": "test"
        }, timeout=10)
        assert r.status_code == 403

    def test_admin_can_create_and_toggle_rule(self):
        s = STATE["admin_session"]
        rule_id_str = f"TEST_R_{uuid.uuid4().hex[:6]}"
        r = s.post(f"{BASE_URL}/api/rules", json={
            "rule_id": rule_id_str, "municipality": "generic", "category": "test",
            "clause_ref": "T.3", "title": "Test rule", "description": "for test",
            "check": {"type": "field_present", "field": "storeys"},
            "severity": "minor", "source": "pytest"
        }, timeout=10)
        assert r.status_code == 200, r.text
        rule = r.json()
        internal_id = rule["id"]
        # Toggle inactive
        r2 = s.put(f"{BASE_URL}/api/rules/{internal_id}/toggle",
                   json={"active": False}, timeout=10)
        assert r2.status_code == 200
