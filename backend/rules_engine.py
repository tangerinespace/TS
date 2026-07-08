"""Deterministic rules engine + building classification (Part 3 vs Part 9)."""
import uuid
from datetime import datetime, timezone

PART9_OCCUPANCIES = {"residential", "detached_dwelling", "semi_detached", "townhouse", "small_business", "mercantile_small", "office_small"}
PART3_OCCUPANCIES = {"assembly", "care", "detention", "high_hazard", "apartment_large", "industrial_large"}


def classify_building(data: dict, extracted: dict) -> dict:
    """Classify Part 3 vs Part 9 with evidence and confidence."""
    factors = []
    storeys = data.get("storeys") or extracted.get("storeys")
    area = data.get("building_area_m2") or extracted.get("building_area_m2")
    occupancy = data.get("occupancy")

    missing = []
    if storeys is None:
        missing.append("number of storeys")
    if area is None:
        missing.append("building area")
    if not occupancy:
        missing.append("major occupancy")

    if missing:
        return {
            "part": None,
            "label": "Undetermined",
            "confidence": 0.35,
            "status": "uncertain",
            "factors": factors,
            "missing_evidence": missing,
            "rationale": f"Cannot complete NBC 1.3.3 classification: missing {', '.join(missing)}. Route to human reviewer for confirmation.",
        }

    part9_eligible = True
    if storeys > 3:
        part9_eligible = False
        factors.append({"factor": "Building height", "value": f"{storeys} storeys", "evaluation": "Exceeds 3-storey Part 9 limit (NBC 9.1.1.1)"})
    else:
        factors.append({"factor": "Building height", "value": f"{storeys} storeys", "evaluation": "Within 3-storey Part 9 limit"})

    if area > 600:
        part9_eligible = False
        factors.append({"factor": "Building area", "value": f"{area} m²", "evaluation": "Exceeds 600 m² Part 9 limit (NBC 9.1.1.1)"})
    else:
        factors.append({"factor": "Building area", "value": f"{area} m²", "evaluation": "Within 600 m² Part 9 limit"})

    occ_uncertain = False
    if occupancy in PART3_OCCUPANCIES:
        part9_eligible = False
        factors.append({"factor": "Major occupancy", "value": occupancy, "evaluation": "Occupancy requires Part 3 design (NBC 3.1.2)"})
    elif occupancy in PART9_OCCUPANCIES:
        factors.append({"factor": "Major occupancy", "value": occupancy, "evaluation": "Group C / small D-E occupancy eligible for Part 9"})
    else:
        occ_uncertain = True
        factors.append({"factor": "Major occupancy", "value": occupancy, "evaluation": "Occupancy category not recognized by deterministic classifier"})

    # Cross-check IFC extraction vs declared
    conflict = False
    ifc_storeys = extracted.get("storeys")
    if ifc_storeys is not None and data.get("storeys") is not None and ifc_storeys != data.get("storeys"):
        conflict = True
        factors.append({"factor": "Evidence conflict", "value": f"Declared {data['storeys']} storeys vs {ifc_storeys} in IFC model", "evaluation": "Conflicting evidence between intake form and BIM model"})

    if occ_uncertain or conflict:
        return {
            "part": "part9" if part9_eligible else "part3",
            "label": "Part 9 (tentative)" if part9_eligible else "Part 3 (tentative)",
            "confidence": 0.55,
            "status": "uncertain",
            "factors": factors,
            "missing_evidence": [],
            "rationale": "Deterministic evidence conflicts or unrecognized occupancy category. Human confirmation required before findings are final.",
        }

    part = "part9" if part9_eligible else "part3"
    return {
        "part": part,
        "label": "Part 9 - Housing and Small Buildings" if part9_eligible else "Part 3 - Large/Complex Buildings",
        "confidence": 0.92,
        "status": "classified",
        "factors": factors,
        "missing_evidence": [],
        "rationale": ("Building meets all Part 9 applicability limits (≤3 storeys, ≤600 m², Group C/D/E/F3 occupancy) per NBC 9.1.1.1."
                      if part9_eligible else
                      "Building exceeds one or more Part 9 limits; NBC Part 3 requirements apply per NBC 3.1.1."),
    }


OPERATORS = {
    "lte": (lambda a, b: a <= b, "must be ≤"),
    "gte": (lambda a, b: a >= b, "must be ≥"),
    "eq": (lambda a, b: a == b, "must equal"),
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
        finding = {
            "id": str(uuid.uuid4()),
            "project_id": project["id"],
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

        if ctype == "numeric":
            field = check["field"]
            declared = data.get(field)
            extracted = extracted_fields.get(field)
            value = declared if declared is not None else extracted
            source = "intake_form" if declared is not None else ("document_extraction" if extracted is not None else None)
            if value is None:
                finding.update({
                    "status": "info_missing",
                    "confidence": 1.0,
                    "explanation": f"No value for '{field.replace('_', ' ')}' was found in the intake form or extracted documents. This check cannot be evaluated.",
                    "recommended_action": f"Provide '{field.replace('_', ' ')}' in the application data or on dimensioned drawings.",
                })
            else:
                fn, verb = OPERATORS[check["operator"]]
                passed = fn(float(value), float(check["value"]))
                finding["evidence"].append({"field": field, "value": value, "unit": check.get("unit", ""), "source": source})
                if declared is not None and extracted is not None and float(declared) != float(extracted):
                    finding.update({
                        "status": "uncertain",
                        "confidence": 0.5,
                        "explanation": f"Conflicting evidence: intake form declares {declared} {check.get('unit','')} but document extraction found {extracted} {check.get('unit','')}. Requirement: {verb} {check['value']} {check.get('unit','')}.",
                        "recommended_action": "Reviewer must confirm which value is authoritative; applicant may need to reconcile drawings and application form.",
                    })
                    finding["evidence"].append({"field": field, "value": extracted, "unit": check.get("unit", ""), "source": "document_extraction"})
                else:
                    finding.update({
                        "status": "pass" if passed else "fail",
                        "confidence": 0.95 if source == "document_extraction" else 1.0,
                        "explanation": f"Extracted value {value} {check.get('unit','')} {verb.replace('must be','is compared against limit')} {check['value']} {check.get('unit','')} — {'requirement met' if passed else 'requirement NOT met'} ({rule['clause_ref']}).",
                        "recommended_action": "" if passed else f"Revise design so that {field.replace('_',' ')} {verb} {check['value']} {check.get('unit','')}, or apply for a variance.",
                    })

        elif ctype == "doc_required":
            dt = check["doc_type"]
            present = dt in doc_types
            finding["evidence"].append({"field": "document_registry", "value": f"'{dt}' {'present' if present else 'absent'}", "source": "document_registry"})
            finding.update({
                "status": "pass" if present else "info_missing",
                "explanation": (f"Required document type '{dt.replace('_',' ')}' is present in the submission package."
                                if present else
                                f"Required document type '{dt.replace('_',' ')}' was not found in the submission package."),
                "recommended_action": "" if present else f"Upload a {dt.replace('_',' ')} and tag it with the correct document type.",
            })

        elif ctype == "interpretive":
            cond_field = check.get("condition_field")
            if cond_field and not data.get(cond_field):
                continue  # rule not applicable
            finding.update({
                "status": "uncertain",
                "confidence": 0.4,
                "engine": "llm_assisted",
                "explanation": "This clause requires professional interpretation and cannot be resolved deterministically from the extracted data.",
                "recommended_action": "Route to authorized reviewer for interpretation.",
            })

        else:
            continue

        findings.append(finding)

    return findings
