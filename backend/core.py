"""Core API: projects, documents, analysis, findings, workflow, audit, notifications, rules, reports."""
import os
import uuid
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import Response as FastAPIResponse, FileResponse
from pydantic import BaseModel
from typing import Optional

from db import db, UPLOAD_DIR
from auth import get_current_user, require_roles
from seed import MUNICIPALITIES, PERMIT_STREAMS
from extraction import run_extraction
from rules_engine import classify_building, evaluate_rules
from llm_service import explain_uncertain_findings, generate_review_summary
from reports import build_pdf_report, build_excel_report

logger = logging.getLogger(__name__)
core_router = APIRouter(prefix="/api")

ALLOWED_EXTS = {"pdf", "dwg", "dxf", "ifc", "docx", "xlsx", "jpg", "jpeg", "png"}
DOC_TYPES = ["site_plan", "floor_plan", "elevation", "servicing_plan", "grading_plan", "energy_report", "bim_model", "structural", "specification", "form", "other"]


def now_iso():
    return datetime.now(timezone.utc).isoformat()


async def audit(project_id: str, user: dict, action: str, details: str = ""):
    await db.audit_logs.insert_one({
        "id": str(uuid.uuid4()), "project_id": project_id, "user_id": user["id"],
        "user_name": user["name"], "role": user["role"], "action": action,
        "details": details, "timestamp": now_iso(),
    })


async def notify_user(user_id: str, title: str, message: str, project_id: str = None):
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()), "user_id": user_id, "title": title, "message": message,
        "project_id": project_id, "read": False, "created_at": now_iso(),
    })


async def send_email_mock(to_email: str, subject: str, body: str, project_id: str = None):
    """MOCKED email delivery — records the outbound email in the email log."""
    await db.email_log.insert_one({
        "id": str(uuid.uuid4()), "to": to_email, "subject": subject, "body": body,
        "project_id": project_id, "status": "mock_sent", "created_at": now_iso(),
    })
    logger.info(f"[EMAIL MOCK] to={to_email} subject={subject}")


# ---------------- Reference data ----------------
@core_router.get("/meta")
async def get_meta():
    return {"municipalities": MUNICIPALITIES, "permit_streams": PERMIT_STREAMS, "doc_types": DOC_TYPES}


# ---------------- Projects ----------------
class ProjectCreate(BaseModel):
    name: str
    address: str
    municipality: str
    permit_type: str
    description: str = ""
    data: dict = {}


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    description: Optional[str] = None
    data: Optional[dict] = None


@core_router.post("/projects")
async def create_project(body: ProjectCreate, user: dict = Depends(get_current_user)):
    project = {
        "id": str(uuid.uuid4()),
        "applicant_id": user["id"],
        "applicant_name": user["name"],
        "applicant_email": user["email"],
        "name": body.name,
        "address": body.address,
        "municipality": body.municipality,
        "permit_type": body.permit_type,
        "description": body.description,
        "data": body.data,
        "status": "draft",
        "classification": None,
        "ai_summary": None,
        "revision_number": 1,
        "created_at": now_iso(),
        "updated_at": now_iso(),
        "submitted_at": None,
    }
    await db.projects.insert_one(dict(project))
    await audit(project["id"], user, "project_created", f"Project '{body.name}' created for {body.municipality}")
    return project


LIST_PROJECTION = {"_id": 0, "id": 1, "name": 1, "address": 1, "municipality": 1, "permit_type": 1,
                   "status": 1, "classification.label": 1, "finding_counts": 1, "revision_number": 1,
                   "updated_at": 1, "applicant_name": 1, "applicant_id": 1}


@core_router.get("/projects")
async def list_projects(user: dict = Depends(get_current_user)):
    query = {} if user["role"] in ("reviewer", "admin") else {"applicant_id": user["id"]}
    projects = await db.projects.find(query, LIST_PROJECTION).sort("updated_at", -1).limit(200).to_list(200)
    return projects


@core_router.get("/projects/{project_id}")
async def get_project(project_id: str, user: dict = Depends(get_current_user)):
    project = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if user["role"] == "applicant" and project["applicant_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    return project


@core_router.put("/projects/{project_id}")
async def update_project(project_id: str, body: ProjectUpdate, user: dict = Depends(get_current_user)):
    project = await get_project(project_id, user)
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if "data" in updates:
        updates["data"] = {**project.get("data", {}), **updates["data"]}
    updates["updated_at"] = now_iso()
    await db.projects.update_one({"id": project_id}, {"$set": updates})
    await audit(project_id, user, "project_updated", f"Fields updated: {', '.join(updates.keys())}")
    return await db.projects.find_one({"id": project_id}, {"_id": 0})


# ---------------- Documents ----------------
@core_router.post("/projects/{project_id}/documents")
async def upload_document(project_id: str, file: UploadFile = File(...), doc_type: str = Form("other"), user: dict = Depends(get_current_user)):
    project = await get_project(project_id, user)
    ext = (file.filename or "file").rsplit(".", 1)[-1].lower()
    if ext not in ALLOWED_EXTS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type .{ext}. Allowed: {', '.join(sorted(ALLOWED_EXTS))}")
    doc_id = str(uuid.uuid4())
    dest = UPLOAD_DIR / f"{doc_id}.{ext}"
    content = await file.read()
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 50 MB limit")
    dest.write_bytes(content)
    extraction = run_extraction(str(dest), ext)
    document = {
        "id": doc_id, "project_id": project_id, "filename": file.filename, "ext": ext,
        "doc_type": doc_type, "size": len(content), "path": str(dest),
        "uploaded_by": user["name"], "uploaded_at": now_iso(),
        "revision": project.get("revision_number", 1),
        "extraction": extraction,
    }
    await db.documents.insert_one(dict(document))
    await audit(project_id, user, "document_uploaded", f"{file.filename} ({doc_type}) — extraction: {extraction.get('status')}")
    document.pop("path", None)
    return document


@core_router.get("/projects/{project_id}/documents")
async def list_documents(project_id: str, user: dict = Depends(get_current_user)):
    await get_project(project_id, user)
    docs = await db.documents.find({"project_id": project_id}, {"_id": 0, "path": 0}).sort("uploaded_at", -1).limit(50).to_list(50)
    return docs


@core_router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str, user: dict = Depends(get_current_user)):
    doc = await db.documents.find_one({"id": doc_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    await get_project(doc["project_id"], user)
    try:
        os.remove(doc["path"])
    except OSError:
        pass
    await db.documents.delete_one({"id": doc_id})
    await audit(doc["project_id"], user, "document_deleted", doc["filename"])
    return {"message": "deleted"}


# ---------------- Analysis pipeline ----------------
def _collect_extracted_fields(documents: list) -> dict:
    fields = {}
    for d in documents:
        ex = d.get("extraction", {}) or {}
        for k, v in (ex.get("numeric_fields") or {}).items():
            fields.setdefault(k, v)
    return fields


async def run_analysis(project: dict, user: dict) -> dict:
    project_id = project["id"]
    documents = await db.documents.find({"project_id": project_id}, {"_id": 0, "id": 1, "doc_type": 1, "extraction": 1}).limit(100).to_list(100)
    extracted_fields = _collect_extracted_fields(documents)

    # 1. Classification
    classification = classify_building(project.get("data", {}), extracted_fields)
    classification["classified_at"] = now_iso()

    # 2. Deterministic rules (generic + municipality)
    rules = await db.rules.find({"municipality": {"$in": ["generic", project["municipality"]]}, "active": True}, {"_id": 0}).limit(200).to_list(200)
    run_id = str(uuid.uuid4())
    findings = evaluate_rules(rules, project, documents, extracted_fields, run_id)

    # 3. LLM-assisted explanations for uncertain findings (best effort)
    uncertain = [f for f in findings if f["status"] == "uncertain"]
    if uncertain:
        try:
            explanations = await explain_uncertain_findings(project, uncertain)
            for f in uncertain:
                info = explanations.get(f["rule_id"])
                if isinstance(info, dict):
                    f["explanation"] = info.get("explanation", f["explanation"])
                    f["needed_info"] = info.get("needed_info", "")
                    f["recommended_action"] = info.get("recommended_action", f["recommended_action"])
                    f["engine"] = "llm_assisted"
        except Exception as e:
            logger.error(f"LLM assist failed: {e}")

    # 4. Persist (deactivate previous run)
    await db.findings.update_many({"project_id": project_id, "active": True}, {"$set": {"active": False}})
    if findings:
        await db.findings.insert_many([dict(f) for f in findings])

    counts = {}
    for f in findings:
        counts[f["status"]] = counts.get(f["status"], 0) + 1

    await db.projects.update_one({"id": project_id}, {"$set": {
        "classification": classification, "status": "in_review", "updated_at": now_iso(),
        "last_run_id": run_id, "finding_counts": counts,
    }})
    await audit(project_id, user, "analysis_completed",
                f"Run {run_id[:8]}: {len(findings)} checks — " + ", ".join(f"{k}={v}" for k, v in counts.items()))
    return {"classification": classification, "counts": counts, "total": len(findings), "run_id": run_id}


@core_router.post("/projects/{project_id}/submit")
async def submit_project(project_id: str, user: dict = Depends(get_current_user)):
    project = await get_project(project_id, user)
    if project["status"] not in ("draft", "revisions_requested"):
        raise HTTPException(status_code=400, detail=f"Project cannot be submitted from status '{project['status']}'")
    is_resubmission = project["status"] == "revisions_requested"
    if is_resubmission:
        await db.projects.update_one({"id": project_id}, {"$inc": {"revision_number": 1}})
        project["revision_number"] = project.get("revision_number", 1) + 1
    await db.projects.update_one({"id": project_id}, {"$set": {"status": "submitted", "submitted_at": now_iso(), "updated_at": now_iso()}})
    await audit(project_id, user, "resubmitted" if is_resubmission else "submitted",
                f"Revision {project.get('revision_number', 1)} submitted for automated screening")
    project = await db.projects.find_one({"id": project_id}, {"_id": 0})
    result = await run_analysis(project, user)
    # Notify reviewers + applicant email (mocked)
    reviewers = await db.users.find({"role": {"$in": ["reviewer", "admin"]}}, {"_id": 0}).to_list(100)
    for r in reviewers:
        await notify_user(r["id"], "New submission in review queue", f"'{project['name']}' ({project['municipality'].title()}) has completed automated screening.", project_id)
    await send_email_mock(project["applicant_email"], f"Permit submission received — {project['name']}",
                          f"Your submission has completed automated compliance screening. Results: {result['counts']}. A municipal reviewer will now assess the findings. You will be notified of next steps.",
                          project_id)
    await notify_user(project["applicant_id"], "Submission screened", f"Automated screening completed for '{project['name']}'. Awaiting reviewer assessment.", project_id)
    return result


@core_router.post("/projects/{project_id}/analyze")
async def reanalyze_project(project_id: str, user: dict = Depends(require_roles("reviewer", "admin"))):
    project = await get_project(project_id, user)
    return await run_analysis(project, user)


# ---------------- Classification confirmation ----------------
class ClassificationConfirm(BaseModel):
    part: str
    note: str = ""


@core_router.post("/projects/{project_id}/classification/confirm")
async def confirm_classification(project_id: str, body: ClassificationConfirm, user: dict = Depends(require_roles("reviewer", "admin"))):
    project = await get_project(project_id, user)
    cls = project.get("classification") or {}
    cls.update({
        "part": body.part,
        "label": "Part 9 - Housing and Small Buildings" if body.part == "part9" else "Part 3 - Large/Complex Buildings",
        "status": "confirmed", "confidence": 1.0,
        "confirmed_by": user["name"], "confirmed_at": now_iso(), "confirmation_note": body.note,
    })
    await db.projects.update_one({"id": project_id}, {"$set": {"classification": cls, "updated_at": now_iso()}})
    await audit(project_id, user, "classification_confirmed", f"Confirmed as {body.part}. {body.note}")
    return cls


# ---------------- Findings ----------------
@core_router.get("/projects/{project_id}/findings")
async def get_findings(project_id: str, user: dict = Depends(get_current_user)):
    await get_project(project_id, user)
    findings = await db.findings.find({"project_id": project_id, "active": True}, {"_id": 0}).sort("created_at", 1).limit(200).to_list(200)
    order = {"fail": 0, "uncertain": 1, "info_missing": 2, "pass": 3}
    findings.sort(key=lambda f: order.get(f["status"], 4))
    return findings


class FindingReview(BaseModel):
    action: str  # accept | override
    new_status: Optional[str] = None
    rationale: str = ""


@core_router.post("/findings/{finding_id}/review")
async def review_finding(finding_id: str, body: FindingReview, user: dict = Depends(require_roles("reviewer", "admin"))):
    finding = await db.findings.find_one({"id": finding_id}, {"_id": 0})
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")
    if body.action == "accept":
        updates = {"reviewer_status": "accepted", "reviewed_by": user["name"], "reviewed_at": now_iso()}
        detail = f"Accepted finding {finding['rule_id']} ({finding['status']})"
    elif body.action == "override":
        if not body.rationale.strip():
            raise HTTPException(status_code=400, detail="Override rationale is mandatory")
        if body.new_status not in ("pass", "fail", "info_missing", "uncertain"):
            raise HTTPException(status_code=400, detail="Invalid override status")
        updates = {"reviewer_status": "overridden", "status": body.new_status, "override_rationale": body.rationale,
                   "original_status": finding["status"], "reviewed_by": user["name"], "reviewed_at": now_iso()}
        detail = f"Overrode {finding['rule_id']}: {finding['status']} → {body.new_status}. Rationale: {body.rationale}"
    else:
        raise HTTPException(status_code=400, detail="Action must be accept or override")
    await db.findings.update_one({"id": finding_id}, {"$set": updates})
    await audit(finding["project_id"], user, f"finding_{body.action}", detail)
    # Refresh project finding counts after override
    if body.action == "override":
        counts = {}
        async for f in db.findings.find({"project_id": finding["project_id"], "active": True}, {"_id": 0, "status": 1}):
            counts[f["status"]] = counts.get(f["status"], 0) + 1
        await db.projects.update_one({"id": finding["project_id"]}, {"$set": {"finding_counts": counts}})
    return await db.findings.find_one({"id": finding_id}, {"_id": 0})


class CommentInput(BaseModel):
    text: str


@core_router.post("/findings/{finding_id}/comments")
async def add_comment(finding_id: str, body: CommentInput, user: dict = Depends(get_current_user)):
    finding = await db.findings.find_one({"id": finding_id}, {"_id": 0})
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")
    comment = {"id": str(uuid.uuid4()), "finding_id": finding_id, "project_id": finding["project_id"],
               "user_id": user["id"], "user_name": user["name"], "role": user["role"],
               "text": body.text, "created_at": now_iso()}
    await db.comments.insert_one(dict(comment))
    await audit(finding["project_id"], user, "comment_added", f"On {finding['rule_id']}: {body.text[:120]}")
    return comment


@core_router.get("/findings/{finding_id}/comments")
async def get_comments(finding_id: str, user: dict = Depends(get_current_user)):
    return await db.comments.find({"finding_id": finding_id}, {"_id": 0}).sort("created_at", 1).to_list(200)


@core_router.post("/findings/{finding_id}/respond")
async def respond_to_finding(finding_id: str, body: CommentInput, user: dict = Depends(get_current_user)):
    finding = await db.findings.find_one({"id": finding_id}, {"_id": 0})
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")
    await db.findings.update_one({"id": finding_id}, {"$set": {"applicant_response": {"text": body.text, "by": user["name"], "at": now_iso()}}})
    await audit(finding["project_id"], user, "applicant_response", f"On {finding['rule_id']}: {body.text[:120]}")
    return await db.findings.find_one({"id": finding_id}, {"_id": 0})


# ---------------- Reviewer decision ----------------
class Decision(BaseModel):
    action: str  # approve | reject | request_revision
    note: str = ""


@core_router.post("/projects/{project_id}/decision")
async def make_decision(project_id: str, body: Decision, user: dict = Depends(require_roles("reviewer", "admin"))):
    project = await get_project(project_id, user)
    status_map = {"approve": "approved", "reject": "rejected", "request_revision": "revisions_requested"}
    if body.action not in status_map:
        raise HTTPException(status_code=400, detail="Invalid decision action")
    pending_uncertain = await db.findings.count_documents({"project_id": project_id, "active": True, "status": "uncertain", "reviewer_status": "pending"})
    if body.action == "approve" and pending_uncertain > 0:
        raise HTTPException(status_code=400, detail=f"{pending_uncertain} uncertain finding(s) still require human review before approval")
    new_status = status_map[body.action]
    await db.projects.update_one({"id": project_id}, {"$set": {"status": new_status, "updated_at": now_iso(), "decision_note": body.note, "decided_by": user["name"]}})
    await audit(project_id, user, f"decision_{body.action}", body.note or f"Project {new_status}")
    subject = {"approve": "Permit review recommendation: compliant", "reject": "Permit submission rejected", "request_revision": "Revisions requested on your permit submission"}[body.action]
    email_body = (f"Reviewer {user['name']} has completed review of '{project['name']}'. Outcome: {new_status.replace('_', ' ')}. "
                  f"Note: {body.note or 'See findings checklist for details.'} "
                  + ("Please address the itemized issues and resubmit revised documents through the applicant portal." if body.action == "request_revision" else
                     "This recommendation is subject to final authorization by municipal staff."))
    await send_email_mock(project["applicant_email"], subject, email_body, project_id)
    await notify_user(project["applicant_id"], subject, email_body, project_id)
    return {"status": new_status}


# ---------------- AI summary ----------------
@core_router.post("/projects/{project_id}/ai-summary")
async def ai_summary(project_id: str, user: dict = Depends(require_roles("reviewer", "admin"))):
    project = await get_project(project_id, user)
    findings = await db.findings.find({"project_id": project_id, "active": True}, {"_id": 0}).to_list(500)
    summary = await generate_review_summary(project, project.get("classification") or {}, findings)
    await db.projects.update_one({"id": project_id}, {"$set": {"ai_summary": summary}})
    await audit(project_id, user, "ai_summary_generated", "LLM evidence summary generated (Claude Sonnet 4.5)")
    return {"summary": summary}


# ---------------- Audit / notifications / email log ----------------
@core_router.get("/projects/{project_id}/audit")
async def get_audit(project_id: str, user: dict = Depends(get_current_user)):
    await get_project(project_id, user)
    return await db.audit_logs.find({"project_id": project_id}, {"_id": 0}).sort("timestamp", -1).to_list(500)


@core_router.get("/notifications")
async def get_notifications(user: dict = Depends(get_current_user)):
    return await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)


@core_router.post("/notifications/{notif_id}/read")
async def mark_read(notif_id: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"id": notif_id, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"message": "ok"}


@core_router.get("/projects/{project_id}/emails")
async def get_emails(project_id: str, user: dict = Depends(get_current_user)):
    await get_project(project_id, user)
    return await db.email_log.find({"project_id": project_id}, {"_id": 0}).sort("created_at", -1).to_list(100)


# ---------------- Reports ----------------
@core_router.get("/projects/{project_id}/report/pdf")
async def report_pdf(project_id: str, user: dict = Depends(get_current_user)):
    project = await get_project(project_id, user)
    findings = await get_findings(project_id, user)
    audit_logs = await db.audit_logs.find({"project_id": project_id}, {"_id": 0}).sort("timestamp", -1).to_list(50)
    pdf = build_pdf_report(project, project.get("classification"), findings, audit_logs)
    await audit(project_id, user, "report_exported", "PDF compliance report exported")
    return FastAPIResponse(content=pdf, media_type="application/pdf",
                           headers={"Content-Disposition": f'attachment; filename="compliance-report-{project_id[:8]}.pdf"'})


@core_router.get("/projects/{project_id}/report/excel")
async def report_excel(project_id: str, user: dict = Depends(get_current_user)):
    project = await get_project(project_id, user)
    findings = await get_findings(project_id, user)
    xlsx = build_excel_report(project, project.get("classification"), findings)
    await audit(project_id, user, "report_exported", "Excel compliance report exported")
    return FastAPIResponse(content=xlsx, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                           headers={"Content-Disposition": f'attachment; filename="compliance-findings-{project_id[:8]}.xlsx"'})


# ---------------- Rules library (admin) ----------------
@core_router.get("/rules")
async def list_rules(municipality: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"municipality": municipality} if municipality else {}
    return await db.rules.find(query, {"_id": 0}).sort([("municipality", 1), ("category", 1)]).to_list(1000)


class RuleInput(BaseModel):
    rule_id: str
    municipality: str
    category: str
    clause_ref: str
    title: str
    description: str
    check: dict
    severity: str = "major"
    source: str = ""


@core_router.post("/rules")
async def create_rule(body: RuleInput, user: dict = Depends(require_roles("admin"))):
    rule = {**body.model_dump(), "id": str(uuid.uuid4()), "version": "1.0", "effective_date": now_iso()[:10], "active": True}
    await db.rules.insert_one(dict(rule))
    return rule


class RuleToggle(BaseModel):
    active: bool


@core_router.put("/rules/{rule_id}/toggle")
async def toggle_rule(rule_id: str, body: RuleToggle, user: dict = Depends(require_roles("admin"))):
    result = await db.rules.update_one({"id": rule_id}, {"$set": {"active": body.active}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Rule not found")
    return {"message": "updated"}


# ---------------- Dashboard stats ----------------
@core_router.get("/stats/dashboard")
async def dashboard_stats(user: dict = Depends(get_current_user)):
    query = {} if user["role"] in ("reviewer", "admin") else {"applicant_id": user["id"]}
    pipeline = [
        {"$match": query},
        {"$group": {
            "_id": "$status",
            "count": {"$sum": 1},
            "pass": {"$sum": {"$ifNull": ["$finding_counts.pass", 0]}},
            "fail": {"$sum": {"$ifNull": ["$finding_counts.fail", 0]}},
            "info_missing": {"$sum": {"$ifNull": ["$finding_counts.info_missing", 0]}},
            "uncertain": {"$sum": {"$ifNull": ["$finding_counts.uncertain", 0]}},
        }},
    ]
    groups = await db.projects.aggregate(pipeline).to_list(50)
    by_status = {g["_id"]: g["count"] for g in groups}
    finding_totals = {k: sum(g[k] for g in groups) for k in ("pass", "fail", "info_missing", "uncertain")}
    rules_count = await db.rules.count_documents({"active": True})
    return {"projects_total": sum(by_status.values()), "by_status": by_status, "finding_totals": finding_totals, "active_rules": rules_count}
