import { ArrowLeft, FileText, Box } from "lucide-react";
import { STATUS_META, BLUEPRINT_IMAGES } from "../../lib/api";
import { ProjectBadge } from "../StatusBadge";

// Deterministic POC visualization: pseudo-random evidence boxes per finding
export const evidenceBoxes = (findings) =>
  findings.filter((f) => f.status !== "pass").slice(0, 6).map((f, i) => ({
    id: f.id, status: f.status,
    top: 12 + ((i * 17) % 60), left: 8 + ((i * 23) % 55),
    w: 14 + ((i * 7) % 12), h: 8 + ((i * 5) % 8),
    label: f.rule_id,
  }));

const ExtractionPanel = ({ doc }) => {
  const ex = doc?.extraction || {};
  return (
    <div className="mt-4 bg-white border border-gray-200 rounded-md p-4 text-xs" data-testid="extraction-panel">
      <div className="label-caps mb-2">Extraction — {doc.filename} <span className="normal-case font-mono text-gray-400">({ex.method || "n/a"} · {ex.status})</span></div>
      <div className="grid grid-cols-2 gap-4">
        {ex.title_block && Object.keys(ex.title_block).length > 0 && (
          <div>{Object.entries(ex.title_block).map(([k, v]) => <div key={k} className="flex gap-2"><span className="text-gray-500 capitalize w-28">{k.replace(/_/g, " ")}</span><span className="font-mono text-gray-800">{v}</span></div>)}</div>
        )}
        {ex.counts && <div className="font-mono text-gray-800">{Object.entries(ex.counts).map(([k, v]) => `${k}:${v}`).join("  ")}</div>}
        {ex.numeric_fields && Object.keys(ex.numeric_fields).length > 0 && (
          <div>{Object.entries(ex.numeric_fields).map(([k, v]) => <div key={k} className="flex gap-2"><span className="text-gray-500 capitalize w-40">{k.replace(/_/g, " ")}</span><span className="font-mono text-gray-800">{v}</span></div>)}</div>
        )}
        {ex.text_excerpt && <div className="col-span-2 text-gray-500 font-mono whitespace-pre-wrap max-h-24 overflow-auto border-t border-gray-100 pt-2">{ex.text_excerpt}</div>}
        {ex.note && <div className="col-span-2 text-amber-700">{ex.note}</div>}
      </div>
    </div>
  );
};

export const EvidenceViewer = ({ project, docs, selectedDoc, onSelectDoc, findings, onBack, onEvidenceClick }) => {
  const boxes = evidenceBoxes(findings);
  const bp = BLUEPRINT_IMAGES[(project.id?.charCodeAt(0) || 0) % 2];

  return (
    <div className="w-3/5 lg:w-2/3 border-r border-gray-200 h-full overflow-hidden bg-gray-100 flex flex-col relative">
      <div className="bg-white border-b border-gray-200 px-5 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onBack} className="text-gray-500 hover:text-gray-900 transition-colors" data-testid="review-back-button"><ArrowLeft size={17} /></button>
          <div className="min-w-0">
            <div className="font-heading font-bold text-gray-900 truncate">{project.name}</div>
            <div className="text-xs text-gray-500 truncate">{project.address} · <span className="capitalize">{project.municipality}</span> · Rev {project.revision_number}</div>
          </div>
          <ProjectBadge status={project.status} />
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {docs.map((d) => (
            <button key={d.id} onClick={() => onSelectDoc(d)} data-testid={`doc-tab-${d.id}`}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 border transition-colors ${selectedDoc?.id === d.id ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}>
              {d.ext === "ifc" ? <Box size={12} /> : <FileText size={12} />} {d.filename?.slice(0, 18)}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-auto p-6">
        {docs.length === 0 ? (
          <div className="h-full flex items-center justify-center text-gray-500 text-sm">No documents in this submission.</div>
        ) : (
          <div className="relative bg-white border border-gray-300 rounded-md shadow-sm overflow-hidden" data-testid="document-viewer">
            <img src={bp} alt="Drawing sheet" className="w-full object-cover max-h-[52vh]" />
            {boxes.map((b) => (
              <div key={b.id} className="evidence-box group cursor-pointer" data-testid={`evidence-box-${b.label}`}
                style={{ top: `${b.top}%`, left: `${b.left}%`, width: `${b.w}%`, height: `${b.h}%`, borderColor: STATUS_META[b.status]?.hex, backgroundColor: `${STATUS_META[b.status]?.hex}22` }}
                onClick={() => { const f = findings.find((x) => x.id === b.id); if (f) onEvidenceClick(f); }}>
                <span className="absolute -top-5 left-0 text-[10px] font-mono font-bold px-1 rounded" style={{ backgroundColor: STATUS_META[b.status]?.hex, color: "#fff" }}>{b.label}</span>
              </div>
            ))}
            <div className="absolute bottom-2 right-2 bg-white/90 border border-gray-300 rounded px-2 py-1 text-[10px] font-mono text-gray-600">
              Evidence overlay — {selectedDoc?.filename} (POC visualization)
            </div>
          </div>
        )}
        {selectedDoc && <ExtractionPanel doc={selectedDoc} />}
      </div>
    </div>
  );
};
