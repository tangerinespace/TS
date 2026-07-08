"""Deterministic rules engine + building classification (Part 3 vs Part 9)."""
import uuid
from datetime import datetime, timezone

PART9_OCCUPANCIES = {"residential", "detached_dwelling", "semi_detached", "townhouse", "small_business", "mercantile_small", "office_small"}
PART3_OCCUPANCIES = {"assembly", "care", "detention", "high_hazard", "apartment_large", "industrial_large"}


def _missing_classification_inputs(storeys, area, occupancy) -> list:
    missing = []
    if storeys is None:
        missing.append("number of storeys")
    if area is None:
        missing.append("building area")
    if not occupancy:
        missing.append("major occupancy")
    return missing


def _classification_result(part, label, confidence, status, factors, missing, rationale) -> dict:
    return {"part": part, "label": label, "confidence": confidence, "status": status,
            "factors": factors, "missing_evidence": missing, "rationale": rationale}


def _height_factor(storeys, factors: list) -> bool:
    """Append storey factor; return True if within Part 9 limit."""
    within = storeys <= 3
    factors.append({"factor": "Building height", "value": f"{storeys} storeys",
                    "evaluation": "Within 3-storey Part 9 limit" if within else "Exceeds 3-storey Part 9 limit (NBC 9.1.1.1)"})
    return within


def _area_factor(area, factors: list) -> bool:
    within = area <= 600
    factors.append({"factor": "Building area", "value": f"{area} m²",
                    "evaluation": "Within 600 m² Part 9 limit" if within else "Exceeds 600 m² Part 9 limit (NBC 9.1.1.1)"})
    return within


def _occupancy_factor(occupancy, factors: list) -> tuple:
    """Return (part9_ok, uncertain)."""
    if occupancy in PART3_OCCUPANCIES:
        factors.append({"factor": "Major occupancy", "value": occupancy, "evaluation": "Occupancy requires Part 3 design (NBC 3.1.2)"})
        return False, False
    if occupancy in PART9_OCCUPANCIES:
        factors.append({"factor": "Major occupancy", "value": occupancy, "evaluation": "Group C / small D-E occupancy eligible for Part 9"})
        return True, False
    factors.append({"factor": "Major occupancy", "value": occupancy, "evaluation": "Occupancy category not recognized by deterministic classifier"})
    return True, True


def _storey_conflict(data: dict, extracted: dict, factors: list) -> bool:
    """Cross-check IFC extraction vs declared storey count."""
    ifc_storeys = extracted.get("storeys")
    declared = data.get("storeys")
    if ifc_storeys is None or declared is None or ifc_storeys == declared:
        return False
    factors.append({"factor": "Evidence conflict", "value": f"Declared {declared} storeys vs {ifc_storeys} in IFC model",
                    "evaluation": "Conflicting evidence between intake form and BIM model"})
    return True


def classify_building(data: dict, extracted: dict) -> dict:
    """Classify Part 3 vs Part 9 with evidence and confidence."""
    storeys = data.get("storeys") or extracted.get("storeys")
    area = data.get("building_area_m2") or extracted.get("building_area_m2")
    occupancy = data.get("occupancy")

    missing = _missing_classification_inputs(storeys, area, occupancy)
    if missing:
        return _classification_result(
            None, "Undetermined", 0.35, "uncertain", [], missing,
            f"Cannot complete NBC 1.3.3 classification: missing {', '.join(missing)}. Route to human reviewer for confirmation.")

    factors = []
    part9_eligible = _height_factor(storeys, factors)
    part9_eligible = _area_factor(area, factors) and part9_eligible
    occ_ok, occ_uncertain = _occupancy_factor(occupancy, factors)
    part9_eligible = occ_ok and part9_eligible
    conflict = _storey_conflict(data, extracted, factors)

    part = "part9" if part9_eligible else "part3"
    if occ_uncertain or conflict:
        return _classification_result(
            part, "Part 9 (tentative)" if part9_eligible else "Part 3 (tentative)", 0.55, "uncertain", factors, [],
            "Deterministic evidence conflicts or unrecognized occupancy category. Human confirmation required before findings are final.")

    return _classification_result(
        part,
        "Part 9 - Housing and Small Buildings" if part9_eligible else "Part 3 - Large/Complex Buildings",
        0.92, "classified", factors, [],
        ("Building meets all Part 9 applicability limits (≤3 storeys, ≤600 m², Group C/D/E/F3 occupancy) per NBC 9.1.1.1."
         if part9_eligible else
         "Building exceeds one or more Part 9 limits; NBC Part 3 requirements apply per NBC 3.1.1."))


OPERATORS = {
    "lte": (lambda a, b: a <= b, "must be ≤"),
    "gte": (lambda a, b: a >= b, "must be ≥"),
    "eq": (lambda a, b: a == b, "must equal"),
}


def _eval_numeric(finding: dict, check: dict, data: dict, extracted_fields: dict) -> dict:
    field = check["field"]
    declared = data.get(field)
    extracted = extracted_fields.get(field)
    unit = check.get("unit", "")
    label = field.replace("_", " ")

    if declared is None and extracted is None:
        finding.update({
            "status": "info_missing",
            "explanation": f"No value for '{label}' was found in the intake form or extracted documents. This check cannot be evaluated.",
            "recommended_action": f"Provide '{label}' in the application data or on dimensioned drawings.",
        })
        return finding

    value = declared if declared is not None else extracted
    source = "intake_form" if declared is not None else "document_extraction"
    finding["evidence"].append({"field": field, "value": value, "unit": unit, "source": source})
    fn, verb = OPERATORS[check["operator"]]

    if declared is not None and extracted is not None and float(declared) != float(extracted):
        finding["evidence"].append({"field": field, "value": extracted, "unit": unit, "source": "document_extraction"})
        finding.update({
            "status": "uncertain",
            "confidence": 0.5,
            "explanation": f"Conflicting evidence: intake form declares {declared} {unit} but document extraction found {extracted} {unit}. Requirement: {verb} {check['value']} {unit}.",
            "recommended_action": "Reviewer must confirm which value is authoritative; applicant may need to reconcile drawings and application form.",
        })
        return finding

    passed = fn(float(value), float(check["value"]))
    finding.update({
        "status": "pass" if passed else "fail",
        "confidence": 0.95 if source == "document_extraction" else 1.0,
        "explanation": f"Extracted value {value} {unit} {verb.replace('must be', 'is compared against limit')} {check['value']} {unit} — {'requirement met' if passed else 'requirement NOT met'} ({finding['clause_ref']}).",
        "recommended_action": "" if passed else f"Revise design so that {label} {verb} {check['value']} {unit}, or apply for a variance.",
    })
    return finding


def _eval_doc_required(finding: dict, check: dict, doc_types: set) -> dict:
    dt = check["doc_type"]
    present = dt in doc_types
    label = dt.replace("_", " ")
    finding["evidence"].append({"field": "document_registry", "value": f"'{dt}' {'present' if present else 'absent'}", "source": "document_registry"})
    finding.update({
        "status": "pass" if present else "info_missing",
        "explanation": (f"Required document type '{label}' is present in the submission package." if present
                        else f"Required document type '{label}' was not found in the submission package."),
        "recommended_action": "" if present else f"Upload a {label} and tag it with the correct document type.",
    })
    return finding


def _eval_interpretive(finding: dict, check: dict, data: dict):
    cond_field = check.get("condition_field")
    if cond_field and not data.get(cond_field):
        return None  # rule not applicable
    finding.update({
        "status": "uncertain",
        "confidence": 0.4,
        "engine": "llm_assisted",
        "explanation": "This clause requires professional interpretation and cannot be resolved deterministically from the extracted data.",
        "recommended_action": "Route to authorized reviewer for interpretation.",
    })
    return finding


def _base_finding(rule: dict, project_id: str, run_id: str, now: str) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "project_id": project_id,
        "run_id": run_id,
        "rule_id": rule["rule_id"],
        "clause_ref": rule["clause_ref"],
        "title": rule["title"],
        "description": rule["description"],
        "category": rule["category"],
        "municipality": rule["municipality"],
        "severity": rule["severity"],
        "source": rule.get("source", ""),
        "evidence": [],
        "confidence": 1.0,
        "engine": "deterministic",
        "reviewer_status": "pending",
        "override_rationale": None,
        "reviewed_by": None,
        "applicant_response": None,
        "active": True,
        "created_at": now,
    }


def evaluate_rules(rules: list, project: dict, documents: list, extracted_fields: dict, run_id: str) -> list:
    """Run deterministic rules; produce finding dicts with 4-outcome states."""
    data = project.get("data", {})
    doc_types = {d.get("doc_type") for d in documents}
    now = datetime.now(timezone.utc).isoformat()
    findings = []

    for rule in rules:
        check = rule["check"]
        ctype = check.get("type")
        finding = _base_finding(rule, project["id"], run_id, now)
        if ctype == "numeric":
            result = _eval_numeric(finding, check, data, extracted_fields)
        elif ctype == "doc_required":
            result = _eval_doc_required(finding, check, doc_types)
        elif ctype == "interpretive":
            result = _eval_interpretive(finding, check, data)
        else:
            result = None
        if result is not None:
            findings.append(result)

    return findings
