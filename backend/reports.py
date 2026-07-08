"""PDF and Excel compliance report generation."""
import io
from datetime import datetime, timezone

STATUS_LABELS = {"pass": "Pass", "fail": "Fail", "info_missing": "Info Not Available", "uncertain": "Uncertain / Human Review"}
STATUS_COLORS = {"pass": "#15803D", "fail": "#B91C1C", "info_missing": "#B45309", "uncertain": "#4338CA"}


def build_pdf_report(project: dict, classification: dict, findings: list, audit: list) -> bytes:
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, topMargin=0.7 * inch, bottomMargin=0.7 * inch)
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("h1x", parent=styles["Heading1"], fontSize=16, spaceAfter=6)
    h2 = ParagraphStyle("h2x", parent=styles["Heading2"], fontSize=12, spaceAfter=4)
    body = ParagraphStyle("bodyx", parent=styles["Normal"], fontSize=8.5, leading=11)
    small = ParagraphStyle("smallx", parent=styles["Normal"], fontSize=7.5, leading=9, textColor=colors.HexColor("#4B5563"))

    story = [
        Paragraph("Municipal Permit Compliance Report", h1),
        Paragraph(f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} — Decision-support output only; final permit decisions rest with authorized municipal staff.", small),
        Spacer(1, 10),
        Paragraph("Project Information", h2),
    ]
    data = project.get("data", {})
    info_rows = [
        ["Project", project.get("name", "")], ["Address", project.get("address", "")],
        ["Municipality", project.get("municipality", "").title()], ["Permit stream", project.get("permit_type", "").replace("_", " ").title()],
        ["Status", project.get("status", "").replace("_", " ").title()], ["Revision", str(project.get("revision_number", 1))],
        ["Storeys / Area / Height", f"{data.get('storeys', '—')} / {data.get('building_area_m2', '—')} m² / {data.get('building_height_m', '—')} m"],
    ]
    t = Table([[Paragraph(str(a), body), Paragraph(str(b), body)] for a, b in info_rows], colWidths=[1.7 * inch, 5.0 * inch])
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                           ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F3F4F6")),
                           ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 5), ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]))
    story += [t, Spacer(1, 12), Paragraph("Building Classification", h2)]
    if classification:
        story.append(Paragraph(f"<b>{classification.get('label', 'Undetermined')}</b> — confidence {int(classification.get('confidence', 0) * 100)}%", body))
        story.append(Paragraph(classification.get("rationale", ""), body))
    else:
        story.append(Paragraph("Classification not yet performed.", body))
    story += [Spacer(1, 12), Paragraph("Compliance Findings", h2)]

    counts = {}
    for f in findings:
        counts[f["status"]] = counts.get(f["status"], 0) + 1
    story.append(Paragraph(" | ".join(f"{STATUS_LABELS[k]}: {v}" for k, v in counts.items()) or "No findings.", body))
    story.append(Spacer(1, 6))

    if findings:
        rows = [[Paragraph("<b>Clause</b>", body), Paragraph("<b>Check</b>", body), Paragraph("<b>Result</b>", body), Paragraph("<b>Explanation</b>", body)]]
        for f in findings:
            rows.append([
                Paragraph(f.get("clause_ref", ""), small),
                Paragraph(f.get("title", ""), body),
                Paragraph(f"<font color='{STATUS_COLORS.get(f['status'], '#111827')}'><b>{STATUS_LABELS.get(f['status'], f['status'])}</b></font>", body),
                Paragraph((f.get("explanation") or "")[:400], small),
            ])
        ft = Table(rows, colWidths=[1.4 * inch, 1.6 * inch, 1.0 * inch, 2.7 * inch], repeatRows=1)
        ft.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F3F4F6")),
                                ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 4), ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]))
        story.append(ft)

    story += [Spacer(1, 12), Paragraph("Audit Trail (most recent 15)", h2)]
    for a in audit[:15]:
        story.append(Paragraph(f"{a.get('timestamp', '')[:19]} — <b>{a.get('user_name', '')}</b> ({a.get('role', '')}): {a.get('action', '')} — {a.get('details', '')}", small))

    doc.build(story)
    return buf.getvalue()


def build_excel_report(project: dict, classification: dict, findings: list) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = "Findings"
    header_fill = PatternFill("solid", fgColor="F3F4F6")
    headers = ["Rule ID", "Clause", "Title", "Category", "Municipality", "Result", "Confidence", "Severity", "Explanation", "Recommended Action", "Reviewer Status", "Override Rationale"]
    ws.append(headers)
    for c in ws[1]:
        c.font = Font(bold=True)
        c.fill = header_fill
    for f in findings:
        ws.append([f.get("rule_id"), f.get("clause_ref"), f.get("title"), f.get("category"), f.get("municipality"),
                   STATUS_LABELS.get(f.get("status"), f.get("status")), f.get("confidence"), f.get("severity"),
                   f.get("explanation", ""), f.get("recommended_action", ""), f.get("reviewer_status", ""), f.get("override_rationale") or ""])
    widths = [16, 30, 30, 14, 14, 22, 10, 10, 60, 40, 16, 30]
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = w

    ws2 = wb.create_sheet("Project")
    data = project.get("data", {})
    rows = [("Project", project.get("name")), ("Address", project.get("address")), ("Municipality", project.get("municipality")),
            ("Permit stream", project.get("permit_type")), ("Status", project.get("status")),
            ("Classification", (classification or {}).get("label", "Undetermined")),
            ("Confidence", (classification or {}).get("confidence")),
            ("Storeys", data.get("storeys")), ("Building area m²", data.get("building_area_m2")), ("Height m", data.get("building_height_m"))]
    for r in rows:
        ws2.append(r)
    ws2.column_dimensions["A"].width = 22
    ws2.column_dimensions["B"].width = 50

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
