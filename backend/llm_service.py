"""LLM-assisted interpretation using Claude Sonnet 4.5 via emergentintegrations."""
import os
import json
import uuid
import logging
from emergentintegrations.llm.chat import LlmChat, UserMessage

logger = logging.getLogger(__name__)

MODEL = ("anthropic", "claude-sonnet-4-5-20250929")

SYSTEM_MSG = (
    "You are a Canadian building-code compliance assistant supporting municipal permit reviewers. "
    "You never approve or reject permits. You explain uncertainty, identify what evidence is missing, "
    "and recommend reviewer actions. You reference NBC/OBC clauses and municipal bylaws precisely. "
    "Be concise and factual."
)


async def _call(prompt: str) -> str:
    chat = LlmChat(
        api_key=os.environ["EMERGENT_LLM_KEY"],
        session_id=f"permitiq-{uuid.uuid4()}",
        system_message=SYSTEM_MSG,
    ).with_model(*MODEL)
    resp = await chat.send_message(UserMessage(text=prompt))
    return str(resp)


def _parse_json(text: str):
    t = text.strip()
    if t.startswith("```"):
        t = t.split("```")[1]
        if t.startswith("json"):
            t = t[4:]
    try:
        return json.loads(t)
    except Exception:
        start, end = text.find("{"), text.rfind("}")
        if start >= 0 and end > start:
            try:
                return json.loads(text[start:end + 1])
            except Exception:
                return None
    return None


async def explain_uncertain_findings(project: dict, findings: list) -> dict:
    """Return {rule_id: {explanation, needed_info, recommended_action}} for uncertain findings."""
    if not findings:
        return {}
    items = [{
        "rule_id": f["rule_id"],
        "clause": f["clause_ref"],
        "title": f["title"],
        "description": f["description"],
        "current_evidence": f.get("evidence", []),
    } for f in findings[:12]]
    prompt = (
        f"Project context: {json.dumps({'municipality': project.get('municipality'), 'permit_type': project.get('permit_type'), 'address': project.get('address'), 'building_data': project.get('data', {})}, default=str)}\n\n"
        f"The following compliance checks returned UNCERTAIN (require human interpretation):\n{json.dumps(items, default=str)}\n\n"
        "For EACH item, output strict JSON mapping rule_id to an object with keys:\n"
        "  explanation: 2-3 sentences on why this cannot be deterministically resolved and what the clause requires,\n"
        "  needed_info: what additional evidence/documents would help,\n"
        "  recommended_action: concrete next step for the municipal reviewer.\n"
        "Output ONLY the JSON object, no prose."
    )
    try:
        raw = await _call(prompt)
        parsed = _parse_json(raw)
        return parsed if isinstance(parsed, dict) else {}
    except Exception as e:
        logger.error(f"LLM explanation failed: {e}")
        return {}


async def generate_review_summary(project: dict, classification: dict, findings: list) -> str:
    """Evidence summary for reviewers."""
    counts = {}
    for f in findings:
        counts[f["status"]] = counts.get(f["status"], 0) + 1
    fails = [{"clause": f["clause_ref"], "title": f["title"], "explanation": f.get("explanation", "")} for f in findings if f["status"] == "fail"][:8]
    uncertains = [{"clause": f["clause_ref"], "title": f["title"]} for f in findings if f["status"] == "uncertain"][:8]
    prompt = (
        f"Summarize this permit submission for a municipal reviewer.\n"
        f"Project: {json.dumps({'name': project.get('name'), 'address': project.get('address'), 'municipality': project.get('municipality'), 'permit_type': project.get('permit_type'), 'data': project.get('data', {})}, default=str)}\n"
        f"Classification: {json.dumps(classification, default=str)}\n"
        f"Finding counts: {json.dumps(counts)}\n"
        f"Failed checks: {json.dumps(fails, default=str)}\n"
        f"Uncertain checks: {json.dumps(uncertains, default=str)}\n\n"
        "Write a concise reviewer briefing (max 250 words) with: 1) overall submission readiness, "
        "2) key compliance risks, 3) what needs human interpretation and why, 4) suggested review priority. "
        "Use short markdown sections. Do not make any approval decision."
    )
    try:
        return await _call(prompt)
    except Exception as e:
        logger.error(f"LLM summary failed: {e}")
        return "AI summary is temporarily unavailable. Please review findings manually."
