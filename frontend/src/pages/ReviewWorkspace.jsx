import { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Sparkles, RefreshCw, Loader2, Download, CheckCircle2, XCircle, FileWarning } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, STATUS_META } from "../lib/api";
import { FindingCard } from "../components/review/FindingCard";
import { ClassificationPanel } from "../components/review/ClassificationPanel";
import { EvidenceViewer } from "../components/review/EvidenceViewer";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "../components/ui/dialog";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const FILTERS = ["all", "fail", "uncertain", "info_missing", "pass"];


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
  const cls = project.classification;

  return (
    <div className="flex h-[calc(100vh-3.5rem)] w-full overflow-hidden bg-white">
      <EvidenceViewer
        project={project}
        docs={docs}
        selectedDoc={selectedDoc}
        onSelectDoc={setSelectedDoc}
        findings={findings}
        onBack={() => navigate("/dashboard")}
        onEvidenceClick={(f) => { setExpanded(f.id); setFilter("all"); }}
      />
      {/* RIGHT: inspector */}
      <div className="w-2/5 lg:w-1/3 h-full overflow-y-auto bg-white flex flex-col">
        <ClassificationPanel cls={cls} onConfirm={confirmClassification} />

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
