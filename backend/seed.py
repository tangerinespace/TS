"""Seed users and the digital code / rules library."""
import os
import uuid
from datetime import datetime, timezone

MUNICIPALITIES = [
    {"code": "generic", "name": "Generic NBC/OBC Sample", "province": "Canada"},
    {"code": "toronto", "name": "City of Toronto", "province": "ON"},
    {"code": "vancouver", "name": "City of Vancouver", "province": "BC"},
    {"code": "whitehorse", "name": "City of Whitehorse", "province": "YT"},
    {"code": "whitby", "name": "Town of Whitby", "province": "ON"},
]

PERMIT_STREAMS = [
    {"code": "residential_building", "name": "Residential Building Permit (Part 9)"},
    {"code": "zoning", "name": "Zoning Review"},
    {"code": "servicing", "name": "Sewer / Water Servicing"},
]


def _rule(rule_id: str, municipality: str, category: str, clause_ref: str, title: str,
          description: str, check: dict, severity: str = "major", source: str = "") -> dict:
    return {
        "id": str(uuid.uuid4()),
        "rule_id": rule_id,
        "municipality": municipality,
        "category": category,
        "clause_ref": clause_ref,
        "title": title,
        "description": description,
        "check": check,
        "severity": severity,
        "source": source,
        "version": "1.0",
        "effective_date": "2024-01-01",
        "active": True,
    }


SEED_RULES = [
    # ---------- Generic NBC / OBC ----------
    _rule("NBC-9.5.3.1", "generic", "building_code", "NBC 2020 9.5.3.1",
          "Minimum ceiling height in living spaces",
          "Living rooms, dining rooms and kitchens shall have a ceiling height of not less than 2.1 m over the required floor area.",
          {"type": "numeric", "field": "ceiling_height_m", "operator": "gte", "value": 2.1, "unit": "m"},
          source="National Building Code of Canada 2020"),
    _rule("NBC-9.8.2.1", "generic", "building_code", "NBC 2020 9.8.2.1",
          "Stair dimensions and geometry",
          "Rise, run and dimensions of stairs must comply with 9.8.4. Requires drawing-level measurement verification.",
          {"type": "interpretive"},
          source="National Building Code of Canada 2020"),
    _rule("NBC-9.9.9", "generic", "building_code", "NBC 2020 9.9.9",
          "Egress from dwelling units",
          "Every dwelling unit shall be provided with a second means of egress where required. Egress paths must be evaluated against floor plans.",
          {"type": "interpretive"},
          source="National Building Code of Canada 2020"),
    _rule("NBC-9.7.1.1", "generic", "building_code", "NBC 2020 9.7.1.1",
          "Bedroom window egress area",
          "Bedroom windows must provide an unobstructed open portion of at least 0.35 m². Requires window schedule interpretation.",
          {"type": "interpretive"},
          source="National Building Code of Canada 2020"),
    _rule("NBC-9.36", "generic", "building_code", "NBC 2020 9.36",
          "Energy efficiency compliance documentation",
          "An energy efficiency compliance report (9.36 prescriptive or performance path) must be included in the submission.",
          {"type": "doc_required", "doc_type": "energy_report"},
          severity="minor", source="National Building Code of Canada 2020"),
    _rule("DOC-SITE-PLAN", "generic", "documents", "Permit Application Requirements",
          "Site plan required",
          "A site plan showing lot boundaries, setbacks, and building footprint is required for all building permit applications.",
          {"type": "doc_required", "doc_type": "site_plan"}),
    _rule("DOC-FLOOR-PLANS", "generic", "documents", "Permit Application Requirements",
          "Floor plans required",
          "Dimensioned floor plans for all storeys are required.",
          {"type": "doc_required", "doc_type": "floor_plan"}),
    _rule("DOC-ELEVATIONS", "generic", "documents", "Permit Application Requirements",
          "Building elevations required",
          "All building elevations showing height and grade are required.",
          {"type": "doc_required", "doc_type": "elevation"}),

    # ---------- City of Toronto ----------
    _rule("TOR-569-10.5.40.10", "toronto", "zoning", "Toronto Zoning By-law 569-2013 §10.5.40.10",
          "Maximum building height (residential)",
          "The maximum permitted height for a detached house in an R zone is 10.0 m.",
          {"type": "numeric", "field": "building_height_m", "operator": "lte", "value": 10.0, "unit": "m"},
          source="City of Toronto Zoning By-law 569-2013"),
    _rule("TOR-569-10.5.40.70", "toronto", "zoning", "Toronto Zoning By-law 569-2013 §10.5.40.70",
          "Maximum lot coverage",
          "Building coverage must not exceed 33% of the lot area in residential zones.",
          {"type": "numeric", "field": "lot_coverage_percent", "operator": "lte", "value": 33.0, "unit": "%"},
          source="City of Toronto Zoning By-law 569-2013"),
    _rule("TOR-569-10.5.40.60-FY", "toronto", "zoning", "Toronto Zoning By-law 569-2013 §10.5.40.60",
          "Minimum front yard setback",
          "The required minimum front yard setback is 6.0 m or the average of adjacent lots.",
          {"type": "numeric", "field": "front_setback_m", "operator": "gte", "value": 6.0, "unit": "m"},
          source="City of Toronto Zoning By-law 569-2013"),
    _rule("TOR-569-10.5.40.60-SY", "toronto", "zoning", "Toronto Zoning By-law 569-2013 §10.5.40.60",
          "Minimum side yard setback",
          "Minimum side yard setback of 0.9 m is required for detached dwellings.",
          {"type": "numeric", "field": "side_setback_m", "operator": "gte", "value": 0.9, "unit": "m"},
          source="City of Toronto Zoning By-law 569-2013"),
    _rule("TOR-569-10.5.40.60-RY", "toronto", "zoning", "Toronto Zoning By-law 569-2013 §10.5.40.60",
          "Minimum rear yard setback",
          "Minimum rear yard setback of 7.5 m is required.",
          {"type": "numeric", "field": "rear_setback_m", "operator": "gte", "value": 7.5, "unit": "m"},
          source="City of Toronto Zoning By-law 569-2013"),
    _rule("TOR-569-200.5.1", "toronto", "zoning", "Toronto Zoning By-law 569-2013 §200.5.1",
          "Minimum parking spaces",
          "At least 1 parking space per dwelling unit is required (subject to 2021 parking minimums review).",
          {"type": "numeric", "field": "parking_spaces", "operator": "gte", "value": 1, "unit": "spaces"},
          severity="minor", source="City of Toronto Zoning By-law 569-2013"),
    _rule("TOR-SS-150.10", "toronto", "zoning", "Toronto Zoning By-law 569-2013 §150.10",
          "Secondary suite permissions",
          "Secondary suites are permitted subject to unit size, entrance, and parking conditions requiring plan-level interpretation.",
          {"type": "interpretive", "condition_field": "has_secondary_suite"},
          source="City of Toronto Zoning By-law 569-2013"),
    _rule("TOR-SEWER-CONN", "toronto", "servicing", "Toronto Sewers By-law Ch. 681",
          "Site servicing plan required",
          "A site servicing plan showing sanitary, storm and water connections is required for new dwellings.",
          {"type": "doc_required", "doc_type": "servicing_plan"},
          source="Toronto Municipal Code Chapter 681"),

    # ---------- City of Vancouver ----------
    _rule("VAN-ZD-RS-3.4", "vancouver", "zoning", "Vancouver Zoning & Development By-law RS §3.4",
          "Maximum building height",
          "Maximum height for one-family dwellings in RS zones is 9.5 m.",
          {"type": "numeric", "field": "building_height_m", "operator": "lte", "value": 9.5, "unit": "m"},
          source="Vancouver Zoning and Development By-law 3575"),
    _rule("VAN-ZD-RS-3.7", "vancouver", "zoning", "Vancouver Zoning & Development By-law RS §3.7",
          "Maximum site coverage",
          "Site coverage must not exceed 40% of the site area.",
          {"type": "numeric", "field": "lot_coverage_percent", "operator": "lte", "value": 40.0, "unit": "%"},
          source="Vancouver Zoning and Development By-law 3575"),
    _rule("VAN-ZD-RS-3.5", "vancouver", "zoning", "Vancouver Zoning & Development By-law RS §3.5",
          "Minimum front yard setback",
          "A front yard of at least 4.9 m (or 20% of lot depth) must be provided.",
          {"type": "numeric", "field": "front_setback_m", "operator": "gte", "value": 4.9, "unit": "m"},
          source="Vancouver Zoning and Development By-law 3575"),
    _rule("VAN-BBL-10.2", "vancouver", "building_code", "Vancouver Building By-law 2019 Part 10",
          "Energy and GHG compliance (VBBL Part 10)",
          "Vancouver-specific energy performance requirements exceed NBC 9.36 and require an energy model review.",
          {"type": "interpretive"},
          source="Vancouver Building By-law 2019"),
    _rule("VAN-WATER-METER", "vancouver", "servicing", "Vancouver Water Works By-law 4848",
          "Water service and metering plan required",
          "A servicing plan showing the water service connection and meter location is required.",
          {"type": "doc_required", "doc_type": "servicing_plan"},
          source="Vancouver Water Works By-law 4848"),

    # ---------- City of Whitehorse ----------
    _rule("WH-ZB-6.4.4", "whitehorse", "zoning", "Whitehorse Zoning Bylaw 2012-20 §6.4.4",
          "Maximum building height (RS zone)",
          "Maximum principal building height in residential single zones is 10 m.",
          {"type": "numeric", "field": "building_height_m", "operator": "lte", "value": 10.0, "unit": "m"},
          source="City of Whitehorse Zoning Bylaw 2012-20"),
    _rule("WH-ZB-6.4.5-FY", "whitehorse", "zoning", "Whitehorse Zoning Bylaw 2012-20 §6.4.5",
          "Minimum front yard setback",
          "Front yard setback of at least 4.5 m is required in RS zones.",
          {"type": "numeric", "field": "front_setback_m", "operator": "gte", "value": 4.5, "unit": "m"},
          source="City of Whitehorse Zoning Bylaw 2012-20"),
    _rule("WH-ZB-6.4.5-SY", "whitehorse", "zoning", "Whitehorse Zoning Bylaw 2012-20 §6.4.5",
          "Minimum side yard setback",
          "Side yard setback of at least 1.5 m is required in RS zones.",
          {"type": "numeric", "field": "side_setback_m", "operator": "gte", "value": 1.5, "unit": "m"},
          source="City of Whitehorse Zoning Bylaw 2012-20"),
    _rule("WH-ZB-6.4.6", "whitehorse", "zoning", "Whitehorse Zoning Bylaw 2012-20 §6.4.6",
          "Maximum lot coverage",
          "Lot coverage must not exceed 40% in RS zones.",
          {"type": "numeric", "field": "lot_coverage_percent", "operator": "lte", "value": 40.0, "unit": "%"},
          source="City of Whitehorse Zoning Bylaw 2012-20"),
    _rule("WH-SNOW-LOAD", "whitehorse", "building_code", "NBC 2020 9.4.2.2 / Yukon climatic data",
          "Roof snow load design for Whitehorse climate",
          "Roof structure must be designed for Whitehorse ground snow load (Ss = 2.2 kPa). Structural drawings require engineering interpretation.",
          {"type": "interpretive"},
          source="NBC 2020 Appendix C - Whitehorse climatic values"),
    _rule("WH-GRADING", "whitehorse", "servicing", "Whitehorse Building & Plumbing Bylaw 2012-19",
          "Lot grading and drainage plan required",
          "A grading plan demonstrating positive drainage away from foundations is required.",
          {"type": "doc_required", "doc_type": "grading_plan"},
          source="City of Whitehorse Building and Plumbing Bylaw"),

    # ---------- Town of Whitby ----------
    _rule("WHB-ZB-4.1", "whitby", "zoning", "Whitby Zoning By-law 1784 §4.1",
          "Maximum building height (R2 zone)",
          "Maximum building height for detached dwellings is 10.5 m.",
          {"type": "numeric", "field": "building_height_m", "operator": "lte", "value": 10.5, "unit": "m"},
          source="Town of Whitby Zoning By-law 1784"),
    _rule("WHB-ZB-4.2-FY", "whitby", "zoning", "Whitby Zoning By-law 1784 §4.2",
          "Minimum front yard setback",
          "A minimum front yard setback of 6.0 m is required in R2 zones.",
          {"type": "numeric", "field": "front_setback_m", "operator": "gte", "value": 6.0, "unit": "m"},
          source="Town of Whitby Zoning By-law 1784"),
    _rule("WHB-ZB-4.2-SY", "whitby", "zoning", "Whitby Zoning By-law 1784 §4.2",
          "Minimum side yard setback",
          "A minimum interior side yard setback of 1.2 m is required.",
          {"type": "numeric", "field": "side_setback_m", "operator": "gte", "value": 1.2, "unit": "m"},
          source="Town of Whitby Zoning By-law 1784"),
    _rule("WHB-ZB-4.3", "whitby", "zoning", "Whitby Zoning By-law 1784 §4.3",
          "Maximum lot coverage",
          "Lot coverage must not exceed 35% of lot area.",
          {"type": "numeric", "field": "lot_coverage_percent", "operator": "lte", "value": 35.0, "unit": "%"},
          source="Town of Whitby Zoning By-law 1784"),
    _rule("WHB-ZB-5.1", "whitby", "zoning", "Whitby Zoning By-law 1784 §5.1",
          "Minimum parking spaces",
          "At least 2 parking spaces are required for a detached dwelling.",
          {"type": "numeric", "field": "parking_spaces", "operator": "gte", "value": 2, "unit": "spaces"},
          severity="minor", source="Town of Whitby Zoning By-law 1784"),
    _rule("WHB-REG-CONSENT", "whitby", "servicing", "Region of Durham Servicing Standards",
          "Regional servicing consent",
          "Connections to Region of Durham sanitary/water infrastructure require regional consent review of the servicing design.",
          {"type": "interpretive"},
          source="Region of Durham Works Department Standards"),
    _rule("WHB-SERV-PLAN", "whitby", "servicing", "Whitby Site Servicing Standards",
          "Site servicing plan required",
          "A site servicing plan showing sanitary, storm and water connections is required.",
          {"type": "doc_required", "doc_type": "servicing_plan"},
          source="Town of Whitby Engineering Standards"),
]

DEMO_USERS = [
    {"email": "reviewer@permitiq.ca", "password": "Reviewer123!", "name": "Sarah Chen", "role": "reviewer", "organization": "City Building Division"},
    {"email": "applicant@permitiq.ca", "password": "Applicant123!", "name": "Marc Tremblay", "role": "applicant", "organization": "Tremblay Design Studio"},
]


async def seed_all(db) -> None:
    from auth import hash_password, verify_password
    now = datetime.now(timezone.utc).isoformat()
    # Admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@permitiq.ca")
    admin_password = os.environ.get("ADMIN_PASSWORD", "Admin123!")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({"id": str(uuid.uuid4()), "email": admin_email, "password_hash": hash_password(admin_password),
                                   "name": "System Administrator", "role": "admin", "organization": "PermitIQ", "created_at": now})
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}})
    # Demo users
    for u in DEMO_USERS:
        if await db.users.find_one({"email": u["email"]}) is None:
            await db.users.insert_one({"id": str(uuid.uuid4()), "email": u["email"], "password_hash": hash_password(u["password"]),
                                       "name": u["name"], "role": u["role"], "organization": u["organization"], "created_at": now})
    # Rules library
    if await db.rules.count_documents({}) == 0:
        await db.rules.insert_many([dict(r) for r in SEED_RULES])
    # Indexes
    await db.users.create_index("email", unique=True)
    await db.login_attempts.create_index("identifier")
    await db.projects.create_index("applicant_id")
    await db.findings.create_index([("project_id", 1), ("active", 1)])
    await db.audit_logs.create_index("project_id")
    await db.notifications.create_index("user_id")
    await db.rules.create_index([("municipality", 1), ("active", 1)])
