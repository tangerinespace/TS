import { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, FileText, Box, Sparkles, RefreshCw, ThumbsUp, PenLine, MessageSquare, Loader2, Download, CheckCircle2, XCircle, FileWarning } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, STATUS_META, BLUEPRINT_IMAGES } from "../lib/api";
import { FindingBadge, ProjectBadge, ConfidenceBar } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "../components/ui/dialog";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const FILTERS = ["all", "fail", "uncertain", "info_missing", "pass"];

// deterministic pseudo-random evidence boxes per finding
const evidenceBoxes = (findings) =>
  findings.filter((f) => f.status !== "pass").slice(0, 6).map((f, i) => ({
    id: f.id, status: f.status,
    top: 12 + ((i * 17) % 60), left: 8 + ((i * 23) % 55),
    w: 14 + ((i * 7) % 12), h: 8 + ((i * 5) % 8),
    label: f.rule_id,
  }));

function FindingCard({ f, onAction, expanded, onToggle }) {
  const [comments, setComments] = useState(null);
  const [commentText, setCommentText] = useState("");

  useEffect(() => {
    if (expanded && comments === null) api.get(`/findings/${f.id}/comments`).then(({ data }) => setComments(data));
  }, [expanded, comments, f.id]);

  const addComment = async () => {
    try {
      const { data } = await api.post(`/findings/${f.id}/comments`, { text: commentText });
      setComments([...(comments || []), data]);
      setCommentText("");
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className={`border rounded-md bg-white border-l-4 ${STATUS_META[f.status]?.border.replace("border-", "border-l-")} border-gray-200`} data-testid={`finding-card-${f.rule_id}`}>
      <button onClick={onToggle} className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors" data-testid={`finding-toggle-${f.rule_id}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FindingBadge status={f.status} />
            <span className="font-semibold text-sm text-gray-900 truncate">{f.title}</span>
          </div>
          <ConfidenceBar value={f.confidence ?? 1} />
        </div>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-xs font-mono text-gray-500">{f.clause_ref}</span>
          <span className="text-[10px] uppercase tracking-wider text-gray-400">{f.engine === "llm_assisted" ? "LLM-assisted" : "Deterministic"}</span>
          {f.reviewer_status !== "pending" && <span className="text-[10px] uppercase tracking-wider font-bold text-blue-700">{f.reviewer_status} by {f.reviewed_by}</span>}
        </div>
      </button>
      {expanded && (
        <div className="px-4 pb-4 border-t border-gray-100 pt-3 space-y-3">
          <p className="text-sm text-gray-700">{f.explanation}</p>
          {f.evidence?.length > 0 && (
            <div className="bg-gray-50 border border-gray-200 rounded-md p-3">
              <div className="label-caps mb-1.5">Evidence</div>
              {f.evidence.map((e, i) => (
                <div key={i} className="flex gap-2 text-xs font-mono text-gray-800">
                  <span className="text-gray-500 w-40 truncate">{e.field}</span>
                  <span>{String(e.value)} {e.unit}</span>
                  <span className="text-gray-400">← {e.source}</span>
                </div>
              ))}
            </div>
          )}
          {f.needed_info && <p className="text-xs text-gray-600"><span className="font-semibold">Needed info:</span> {typeof f.needed_info === "string" ? f.needed_info : JSON.stringify(f.needed_info)}</p>}
          {f.recommended_action && <p className="text-xs text-gray-600"><span className="font-semibold">Recommended action:</span> {typeof f.recommended_action === "string" ? f.recommended_action : JSON.stringify(f.recommended_action)}</p>}
          {f.override_rationale && <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded px-2.5 py-1.5"><span className="font-semibold">Override rationale:</span> {f.override_rationale} (was: {f.original_status})</p>}
          {f.applicant_response && <p className="text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded px-2.5 py-1.5"><span className="font-semibold">Applicant response:</span> {f.applicant_response.text}</p>}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="gap-1.5 text-xs font-semibold" data-testid={`accept-finding-${f.rule_id}`} disabled={f.reviewer_status === "accepted"} onClick={() => onAction(f, "accept")}>
              <ThumbsUp size={13} /> Accept
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs font-semibold" data-testid={`override-finding-${f.rule_id}`} onClick={() => onAction(f, "override")}>
              <PenLine size={13} /> Override
            </Button>
          </div>
          <div className="pt-2 border-t border-gray-100">
            <div className="label-caps mb-2 flex items-center gap-1.5"><MessageSquare size={11} /> Comments ({comments?.length || 0})</div>
            {(comments || []).map((c) => (
              <div key={c.id} className="text-xs mb-1.5"><span className="font-semibold text-gray-900">{c.user_name}</span> <span className="text-gray-400 uppercase text-[10px]">{c.role}</span> — <span className="text-gray-700">{c.text}</span></div>
            ))}
            <div className="flex gap-2 mt-2">
              <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Add comment…" data-testid={`comment-input-${f.rule_id}`}
                className="flex-1 border border-gray-300 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600" />
              <Button size="sm" variant="outline" className="text-xs font-semibold" data-testid={`comment-submit-${f.rule_id}`} disabled={!commentText.trim()} onClick={addComment}>Post</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReviewWorkspace() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [docs, setDocs] = useState([]);
  const [findings, setFindings] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [filter, setFilter] = useState("all");
  const [expanded, setExpanded] = useState(null);
  const [overrideTarget, setOverrideTarget] = useState(null);
  const [overrideStatus, setOverrideStatus] = useState("pass");
  const [overrideRationale, setOverrideRationale] = useState("");
  const [decisionAction, setDecisionAction] = useState(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [aiSummary, setAiSummary] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);

  const load = useCallback(() => {
    api.get(`/projects/${id}`).then(({ data }) => { setProject(data); setAiSummary(data.ai_summary); });
    api.get(`/projects/${id}/documents`).then(({ data }) => { setDocs(data); setSelectedDoc((s) => s || data[0] || null); });
    api.get(`/projects/${id}/findings`).then(({ data }) => setFindings(data));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const onAction = async (f, action) => {
    if (action === "override") {
      setOverrideTarget(f);
      setOverrideStatus(f.status === "pass" ? "fail" : "pass");
      setOverrideRationale("");
      return;
    }
    try {
      await api.post(`/findings/${f.id}/review`, { action: "accept" });
      toast.success(`Finding ${f.rule_id} accepted`);
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const submitOverride = async () => {
    try {
      await api.post(`/findings/${overrideTarget.id}/review`, { action: "override", new_status: overrideStatus, rationale: overrideRationale });
      toast.success("Override recorded with rationale");
      setOverrideTarget(null);
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const submitDecision = async () => {
    try {
      await api.post(`/projects/${id}/decision`, { action: decisionAction, note: decisionNote });
      toast.success("Decision recorded; applicant notified");
      setDecisionAction(null);
      setDecisionNote("");
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const genSummary = async () => {
    setAiLoading(true);
    try {
      const { data } = await api.post(`/projects/${id}/ai-summary`);
      setAiSummary(data.summary);
    } catch (e) { toast.error(errMsg(e)); }
    finally { setAiLoading(false); }
  };

  const reanalyze = async () => {
    setReanalyzing(true);
    try {
      await api.post(`/projects/${id}/analyze`);
      toast.success("Checks re-run");
      load();
    } catch (e) { toast.error(errMsg(e)); }
    finally { setReanalyzing(false); }
  };

  const confirmClassification = async (part) => {
    try {
      await api.post(`/projects/${id}/classification/confirm`, { part, note: "Confirmed in review workspace" });
      toast.success("Classification confirmed");
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  if (!project) return <div className="p-12 text-center text-gray-500">Loading…</div>;

  const shown = filter === "all" ? findings : findings.filter((f) => f.status === filter);
  const counts = findings.reduce((a, f) => ({ ...a, [f.status]: (a[f.status] || 0) + 1 }), {});
  const boxes = evidenceBoxes(findings);
  const cls = project.classification;
  const bp = BLUEPRINT_IMAGES[(project.id?.charCodeAt(0) || 0) % 2];
  const ex = selectedDoc?.extraction || {};

  return (
    <div className="flex h-[calc(100vh-3.5rem)] w-full overflow-hidden bg-white">
      {/* LEFT: document / evidence viewer */}
      <div className="w-3/5 lg:w-2/3 border-r border-gray-200 h-full overflow-hidden bg-gray-100 flex flex-col relative">
        <div className="bg-white border-b border-gray-200 px-5 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => navigate("/dashboard")} className="text-gray-500 hover:text-gray-900 transition-colors" data-testid="review-back-button"><ArrowLeft size={17} /></button>
            <div className="min-w-0">
              <div className="font-heading font-bold text-gray-900 truncate">{project.name}</div>
              <div className="text-xs text-gray-500 truncate">{project.address} · <span className="capitalize">{project.municipality}</span> · Rev {project.revision_number}</div>
            </div>
            <ProjectBadge status={project.status} />
          </div>
          <div className="flex gap-1.5 overflow-x-auto">
            {docs.map((d) => (
              <button key={d.id} onClick={() => setSelectedDoc(d)} data-testid={`doc-tab-${d.id}`}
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
                  onClick={() => { const f = findings.find((x) => x.id === b.id); if (f) { setExpanded(f.id); setFilter("all"); } }}>
                  <span className="absolute -top-5 left-0 text-[10px] font-mono font-bold px-1 rounded" style={{ backgroundColor: STATUS_META[b.status]?.hex, color: "#fff" }}>{b.label}</span>
                </div>
              ))}
              <div className="absolute bottom-2 right-2 bg-white/90 border border-gray-300 rounded px-2 py-1 text-[10px] font-mono text-gray-600">
                Evidence overlay — {selectedDoc?.filename} (POC visualization)
              </div>
            </div>
          )}
          {selectedDoc && (
            <div className="mt-4 bg-white border border-gray-200 rounded-md p-4 text-xs" data-testid="extraction-panel">
              <div className="label-caps mb-2">Extraction — {selectedDoc.filename} <span className="normal-case font-mono text-gray-400">({ex.method || "n/a"} · {ex.status})</span></div>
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
          )}
        </div>
      </div>

      {/* RIGHT: inspector */}
      <div className="w-2/5 lg:w-1/3 h-full overflow-y-auto bg-white flex flex-col">
        <div className="p-5 border-b border-gray-200">
          <div className="flex items-center justify-between mb-3">
            <span className="label-caps">Building classification</span>
            {cls && <ConfidenceBar value={cls.confidence || 0} />}
          </div>
          {cls ? (
            <>
              <div className="font-heading font-bold text-gray-900">{cls.label || "Undetermined"}</div>
              <p className="text-xs text-gray-600 mt-1">{cls.rationale}</p>
              {cls.factors?.length > 0 && (
                <div className="mt-2 space-y-1">
                  {cls.factors.map((f, i) => (
                    <div key={i} className="text-xs flex gap-2"><span className="font-mono text-gray-500 w-32 shrink-0">{f.factor}</span><span className="text-gray-800">{f.value} — {f.evaluation}</span></div>
                  ))}
                </div>
              )}
              {cls.status !== "confirmed" && (
                <div className="flex gap-2 mt-3">
                  <Button size="sm" variant="outline" className="text-xs font-semibold" data-testid="confirm-part9-button" onClick={() => confirmClassification("part9")}>Confirm Part 9</Button>
                  <Button size="sm" variant="outline" className="text-xs font-semibold" data-testid="confirm-part3-button" onClick={() => confirmClassification("part3")}>Confirm Part 3</Button>
                </div>
              )}
              {cls.status === "confirmed" && <div className="text-xs text-green-700 font-semibold mt-2">✓ Confirmed by {cls.confirmed_by}</div>}
            </>
          ) : (
            <p className="text-xs text-gray-500">Not yet classified — run analysis.</p>
          )}
        </div>

        <div className="p-5 border-b border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="label-caps flex items-center gap-1.5"><Sparkles size={12} /> AI reviewer briefing</span>
            <Button size="sm" variant="outline" className="text-xs font-semibold gap-1.5" data-testid="ai-summary-button" disabled={aiLoading} onClick={genSummary}>
              {aiLoading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} {aiSummary ? "Regenerate" : "Generate"}
            </Button>
          </div>
          {aiSummary ? <div className="text-xs text-gray-700 whitespace-pre-wrap max-h-48 overflow-auto bg-gray-50 border border-gray-200 rounded-md p-3" data-testid="ai-summary-content">{aiSummary}</div>
            : <p className="text-xs text-gray-500">Claude Sonnet 4.5 summarizes evidence, risks and review priorities. Advisory only — never a decision.</p>}
        </div>

        <div className="p-5 flex-1">
          <div className="flex items-center justify-between mb-3">
            <span className="label-caps">Findings ({findings.length})</span>
            <div className="flex gap-1.5">
              <Button size="sm" variant="ghost" className="text-xs gap-1" data-testid="reanalyze-button" disabled={reanalyzing} onClick={reanalyze}>
                <RefreshCw size={12} className={reanalyzing ? "animate-spin" : ""} /> Re-run
              </Button>
              <a href={`${BACKEND_URL}/api/projects/${id}/report/pdf`} target="_blank" rel="noreferrer">
                <Button size="sm" variant="ghost" className="text-xs gap-1" data-testid="review-export-pdf"><Download size={12} /> PDF</Button>
              </a>
            </div>
          </div>
          <div className="flex gap-1.5 mb-3 flex-wrap">
            {FILTERS.map((s) => (
              <button key={s} onClick={() => setFilter(s)} data-testid={`filter-${s}`}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${filter === s ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"}`}>
                {s === "all" ? `All ${findings.length}` : `${STATUS_META[s].label} ${counts[s] || 0}`}
              </button>
            ))}
          </div>
          <div className="space-y-2.5">
            {shown.length === 0 && <div className="text-xs text-gray-500 py-6 text-center">No findings in this category.</div>}
            {shown.map((f) => (
              <FindingCard key={f.id} f={f} onAction={onAction} expanded={expanded === f.id} onToggle={() => setExpanded(expanded === f.id ? null : f.id)} />
            ))}
          </div>
        </div>

        <div className="sticky bottom-0 bg-white border-t border-gray-200 p-4 flex gap-2">
          <Button className="flex-1 bg-green-700 hover:bg-green-800 text-white font-semibold gap-1.5" size="sm" data-testid="decision-approve-button" onClick={() => setDecisionAction("approve")}>
            <CheckCircle2 size={14} /> Recommend
          </Button>
          <Button className="flex-1 font-semibold gap-1.5" size="sm" variant="outline" data-testid="decision-revision-button" onClick={() => setDecisionAction("request_revision")}>
            <FileWarning size={14} /> Revisions
          </Button>
          <Button className="flex-1 bg-red-600 hover:bg-red-700 text-white font-semibold gap-1.5" size="sm" data-testid="decision-reject-button" onClick={() => setDecisionAction("reject")}>
            <XCircle size={14} /> Reject
          </Button>
        </div>
      </div>

      {/* Override dialog */}
      <Dialog open={!!overrideTarget} onOpenChange={(o) => !o && setOverrideTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading">Override finding</DialogTitle>
            <DialogDescription>{overrideTarget?.clause_ref} — {overrideTarget?.title}. Rationale is mandatory and recorded in the audit trail.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <div className="label-caps mb-1.5">New status</div>
              <Select value={overrideStatus} onValueChange={setOverrideStatus}>
                <SelectTrigger data-testid="override-status-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pass">Pass / Meets Requirement</SelectItem>
                  <SelectItem value="fail">Fail / Does Not Meet</SelectItem>
                  <SelectItem value="info_missing">Information Not Available</SelectItem>
                  <SelectItem value="uncertain">Uncertain / Human Interpretation</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <div className="label-caps mb-1.5">Rationale *</div>
              <Textarea data-testid="override-rationale-input" rows={3} value={overrideRationale} onChange={(e) => setOverrideRationale(e.target.value)} placeholder="Professional justification for overriding the automated result…" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOverrideTarget(null)} className="font-semibold">Cancel</Button>
            <Button data-testid="override-submit-button" disabled={!overrideRationale.trim()} onClick={submitOverride} className="bg-gray-900 hover:bg-gray-800 text-white font-semibold">Record override</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Decision dialog */}
      <Dialog open={!!decisionAction} onOpenChange={(o) => !o && setDecisionAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading capitalize">{decisionAction?.replace("_", " ")}</DialogTitle>
            <DialogDescription>
              This records a reviewer recommendation and notifies the applicant by email (mock) and in-app notification. Final permit issuance remains with authorized municipal staff.
            </DialogDescription>
          </DialogHeader>
          <Textarea data-testid="decision-note-input" rows={3} value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} placeholder="Note to applicant / file record…" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDecisionAction(null)} className="font-semibold">Cancel</Button>
            <Button data-testid="decision-submit-button" onClick={submitDecision} className="bg-gray-900 hover:bg-gray-800 text-white font-semibold">Confirm</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
