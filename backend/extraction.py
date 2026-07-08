"""PDF text extraction (title block fields) and IFC model parsing."""
import re
import logging

logger = logging.getLogger(__name__)

TITLE_BLOCK_PATTERNS = {
    "owner": r"(?:owner|client|propri[ée]taire)\s*[:\-]\s*([^\n\r]{2,60})",
    "designer": r"(?:designer|designed by|architect|drawn by|concepteur)\s*[:\-]\s*([^\n\r]{2,60})",
    "project_name": r"(?:project|projet)\s*[:\-]\s*([^\n\r]{2,80})",
    "revision": r"(?:rev(?:ision)?\.?\s*(?:no\.?|#)?)\s*[:\-]?\s*([A-Z0-9]{1,6})\b",
    "scale": r"(?:scale|[ée]chelle)\s*[:\-]\s*([^\n\r]{1,20})",
    "date": r"(?:date)\s*[:\-]\s*([0-9]{1,4}[/\-][0-9]{1,2}[/\-][0-9]{1,4})",
    "drawing_number": r"(?:d(?:w|r)g\.?\s*(?:no\.?|#)|drawing\s*(?:no\.?|#)|sheet)\s*[:\-]?\s*([A-Z0-9\-\.]{1,15})",
}

NUMERIC_PATTERNS = {
    "building_height_m": r"(?:building\s+height|hauteur)\s*[:\-=]?\s*([0-9]+(?:\.[0-9]+)?)\s*m",
    "building_area_m2": r"(?:building\s+area|gross\s+floor\s+area|gfa)\s*[:\-=]?\s*([0-9]+(?:\.[0-9]+)?)\s*(?:m2|m²|sq\.?\s*m)",
    "lot_area_m2": r"(?:lot\s+area|site\s+area)\s*[:\-=]?\s*([0-9]+(?:\.[0-9]+)?)\s*(?:m2|m²|sq\.?\s*m)",
    "storeys": r"(?:storeys|stories|number\s+of\s+storeys)\s*[:\-=]?\s*([0-9]+)",
}


def _match_fields(text: str, patterns: dict, numeric: bool = False) -> dict:
    """Apply regex patterns to text; return matched fields (optionally cast to float)."""
    out = {}
    for key, pattern in patterns.items():
        m = re.search(pattern, text, re.IGNORECASE)
        if not m:
            continue
        if numeric:
            try:
                out[key] = float(m.group(1))
            except ValueError:
                continue
        else:
            out[key] = m.group(1).strip()
    return out


def _read_pdf_text(path: str, max_pages: int = 5) -> tuple:
    import pdfplumber
    with pdfplumber.open(path) as pdf:
        page_count = len(pdf.pages)
        text = "\n".join((page.extract_text() or "") for page in pdf.pages[:max_pages])
    return text, page_count


def extract_pdf(path: str) -> dict:
    try:
        full_text, page_count = _read_pdf_text(path)
        has_text = bool(full_text.strip())
        return {
            "status": "extracted" if has_text else "no_text_found",
            "method": "pdfplumber_text",
            "page_count": page_count,
            "char_count": len(full_text),
            "title_block": _match_fields(full_text, TITLE_BLOCK_PATTERNS),
            "numeric_fields": _match_fields(full_text, NUMERIC_PATTERNS, numeric=True),
            "text_excerpt": full_text[:1200],
            "note": "" if has_text else "No embedded text layer found. Scanned drawing likely requires OCR (image-based OCR queued for workstation tier in production).",
        }
    except Exception as e:
        logger.exception("PDF extraction failed")
        return {"status": "error", "method": "pdfplumber_text", "error": str(e)}


def _storey_summaries(storeys: list) -> list:
    return [{"name": s.Name or "Unnamed", "elevation": float(s.Elevation) if s.Elevation is not None else None}
            for s in storeys[:20]]


def _numeric_fields_from_ifc(storey_count: int, storey_info: list) -> dict:
    fields = {}
    if storey_count > 0:
        fields["storeys"] = storey_count
    elevations = [s["elevation"] for s in storey_info if s["elevation"] is not None]
    if len(elevations) >= 2:
        spread = max(elevations) - min(elevations)
        height = spread / 1000.0 if max(elevations) > 100 else spread
        if 2 < height < 150:
            fields["building_height_m"] = round(height, 2)
    return fields


def _ifc_counts(model) -> dict:
    return {
        "storeys": len(model.by_type("IfcBuildingStorey")),
        "spaces": len(model.by_type("IfcSpace")),
        "walls": len(model.by_type("IfcWall")) + len(model.by_type("IfcWallStandardCase")),
        "doors": len(model.by_type("IfcDoor")),
        "windows": len(model.by_type("IfcWindow")),
        "stairs": len(model.by_type("IfcStair")),
    }


def extract_ifc(path: str) -> dict:
    try:
        import ifcopenshell
        model = ifcopenshell.open(path)
        storeys = model.by_type("IfcBuildingStorey")
        projects = model.by_type("IfcProject")
        buildings = model.by_type("IfcBuilding")
        storey_info = _storey_summaries(storeys)
        counts = _ifc_counts(model)
        missing_psets = [] if counts["spaces"] else ["IfcSpace entities missing - room-level checks unavailable"]
        return {
            "status": "extracted",
            "method": "ifcopenshell",
            "schema": model.schema,
            "project_name": projects[0].Name if projects and projects[0].Name else None,
            "building_name": buildings[0].Name if buildings and buildings[0].Name else None,
            "counts": counts,
            "storey_details": storey_info,
            "numeric_fields": _numeric_fields_from_ifc(len(storeys), storey_info),
            "ids_validation": {"missing": missing_psets, "note": "IDS-style completeness check (POC subset)"},
        }
    except Exception as e:
        logger.exception("IFC extraction failed")
        return {"status": "error", "method": "ifcopenshell", "error": str(e)}


def extract_dwg(path: str) -> dict:
    return {
        "status": "queued_workstation",
        "method": "cv_dwg_pipeline",
        "note": "DWG/DXF geometry analysis is processed by the workstation CV service tier. File registered and queued (mocked in POC).",
    }


def run_extraction(path: str, ext: str) -> dict:
    ext = ext.lower()
    if ext == "pdf":
        return extract_pdf(path)
    if ext == "ifc":
        return extract_ifc(path)
    if ext in ("dwg", "dxf"):
        return extract_dwg(path)
    return {"status": "registered", "method": "none", "note": f"No automated extractor for .{ext}; file stored in registry."}
