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


def extract_pdf(path: str) -> dict:
    try:
        import pdfplumber
        text_parts = []
        with pdfplumber.open(path) as pdf:
            page_count = len(pdf.pages)
            for page in pdf.pages[:5]:
                t = page.extract_text() or ""
                text_parts.append(t)
        full_text = "\n".join(text_parts)
        fields = {}
        for key, pattern in TITLE_BLOCK_PATTERNS.items():
            m = re.search(pattern, full_text, re.IGNORECASE)
            if m:
                fields[key] = m.group(1).strip()
        numeric = {}
        for key, pattern in NUMERIC_PATTERNS.items():
            m = re.search(pattern, full_text, re.IGNORECASE)
            if m:
                try:
                    numeric[key] = float(m.group(1))
                except ValueError:
                    pass
        return {
            "status": "extracted" if full_text.strip() else "no_text_found",
            "method": "pdfplumber_text",
            "page_count": page_count,
            "char_count": len(full_text),
            "title_block": fields,
            "numeric_fields": numeric,
            "text_excerpt": full_text[:1200],
            "note": "" if full_text.strip() else "No embedded text layer found. Scanned drawing likely requires OCR (image-based OCR queued for workstation tier in production).",
        }
    except Exception as e:
        logger.exception("PDF extraction failed")
        return {"status": "error", "method": "pdfplumber_text", "error": str(e)}


def extract_ifc(path: str) -> dict:
    try:
        import ifcopenshell
        model = ifcopenshell.open(path)
        storeys = model.by_type("IfcBuildingStorey")
        spaces = model.by_type("IfcSpace")
        projects = model.by_type("IfcProject")
        buildings = model.by_type("IfcBuilding")
        storey_info = []
        for s in storeys[:20]:
            storey_info.append({"name": s.Name or "Unnamed", "elevation": float(s.Elevation) if s.Elevation is not None else None})
        result = {
            "status": "extracted",
            "method": "ifcopenshell",
            "schema": model.schema,
            "project_name": projects[0].Name if projects and projects[0].Name else None,
            "building_name": buildings[0].Name if buildings and buildings[0].Name else None,
            "counts": {
                "storeys": len(storeys),
                "spaces": len(spaces),
                "walls": len(model.by_type("IfcWall")) + len(model.by_type("IfcWallStandardCase")),
                "doors": len(model.by_type("IfcDoor")),
                "windows": len(model.by_type("IfcWindow")),
                "stairs": len(model.by_type("IfcStair")),
            },
            "storey_details": storey_info,
            "numeric_fields": {},
        }
        if len(storeys) > 0:
            result["numeric_fields"]["storeys"] = len(storeys)
        # Attempt height from storey elevations
        elevations = [s["elevation"] for s in storey_info if s["elevation"] is not None]
        if len(elevations) >= 2:
            height = (max(elevations) - min(elevations)) / 1000.0 if max(elevations) > 100 else max(elevations) - min(elevations)
            if 2 < height < 150:
                result["numeric_fields"]["building_height_m"] = round(height, 2)
        missing_psets = []
        if not spaces:
            missing_psets.append("IfcSpace entities missing - room-level checks unavailable")
        result["ids_validation"] = {"missing": missing_psets, "note": "IDS-style completeness check (POC subset)"}
        return result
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
