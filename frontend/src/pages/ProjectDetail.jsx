import { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, FileText, Send, Download, History, Mail, MessageSquare, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../lib/api";
import { ProjectBadge, ConfidenceBar } from "../components/StatusBadge";
import { DocumentsTab } from "../components/project/DocumentsTab";
import { ChecklistTab } from "../components/project/ChecklistTab";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Textarea } from "../components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../components/ui/dialog";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [docs, setDocs] = useState([]);
  const [findings, setFindings] = useState([]);
  const [audit, setAudit] = useState([]);
  const [emails, setEmails] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [respondTo, setRespondTo] = useState(null);
  const [responseText, setResponseText] = useState("");

  const load = useCallback(() => {
    api.get(`/projects/${id}`).then(({ data }) => setProject(data)).catch((e) => toast.error(errMsg(e)));
    api.get(`/projects/${id}/documents`).then(({ data }) => setDocs(data));
    api.get(`/projects/${id}/findings`).then(({ data }) => setFindings(data));
    api.get(`/projects/${id}/audit`).then(({ data }) => setAudit(data));
    api.get(`/projects/${id}/emails`).then(({ data }) => setEmails(data));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    setSubmitting(true);
    try {
      const { data } = await api.post(`/projects/${id}/submit`);
      toast.success(`Screening complete: ${data.total} checks run`);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSubmitting(false);
    }
  };

  const respond = async () => {
    try {
      await api.post(`/findings/${respondTo.id}/respond`, { text: responseText });
      toast.success("Response recorded");
      setRespondTo(null);
      setResponseText("");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  if (!project) return <div className="p-12 text-center text-gray-500">Loading…</div>;

  const canSubmit = ["draft", "revisions_requested"].includes(project.status);
  const issues = findings.filter((f) => f.status !== "pass");
  const cls = project.classification;

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <button onClick={() => navigate("/dashboard")} className="flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-gray-900 mb-4 transition-colors" data-testid="back-to-dashboard">
        <ArrowLeft size={15} /> Dashboard
      </button>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="font-heading text-3xl font-black tracking-tight text-gray-900">{project.name}</h1>
            <ProjectBadge status={project.status} />
          </div>
          <p className="text-sm text-gray-600">{project.address} · <span className="capitalize">{project.municipality}</span> · <span className="capitalize">{project.permit_type?.replace(/_/g, " ")}</span> · Revision {project.revision_number}</p>
        </div>
        <div className="flex gap-2">
          <a href={`${BACKEND_URL}/api/projects/${id}/report/pdf`} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm" className="gap-1.5 font-semibold" data-testid="export-pdf-button"><Download size={14} /> PDF Report</Button>
          </a>
          <a href={`${BACKEND_URL}/api/projects/${id}/report/excel`} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm" className="gap-1.5 font-semibold" data-testid="export-excel-button"><Download size={14} /> Excel</Button>
          </a>
          {canSubmit && (
            <Button onClick={submit} disabled={submitting || docs.length === 0} data-testid="submit-project-button" className="bg-gray-900 hover:bg-gray-800 text-white gap-1.5 font-semibold" size="sm">
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              {submitting ? "Running compliance screening…" : project.status === "revisions_requested" ? "Resubmit" : "Submit for screening"}
            </Button>
          )}
        </div>
      </div>

      {cls && (
        <div className="bg-white border border-gray-200 rounded-md p-5 mb-6 flex flex-wrap items-center justify-between gap-4" data-testid="classification-summary">
          <div>
            <div className="label-caps mb-1">Building classification</div>
            <div className="font-heading text-lg font-bold text-gray-900">{cls.label || "Undetermined"}</div>
            <div className="text-xs text-gray-500 mt-0.5 max-w-2xl">{cls.rationale}</div>
          </div>
          <ConfidenceBar value={cls.confidence || 0} />
        </div>
      )}

      <Tabs defaultValue="documents">
        <TabsList className="mb-4">
          <TabsTrigger value="documents" data-testid="tab-documents" className="gap-1.5 font-semibold"><FileText size={14} /> Documents ({docs.length})</TabsTrigger>
          <TabsTrigger value="checklist" data-testid="tab-checklist" className="gap-1.5 font-semibold"><MessageSquare size={14} /> Issue Checklist ({issues.length})</TabsTrigger>
          <TabsTrigger value="activity" data-testid="tab-activity" className="gap-1.5 font-semibold"><History size={14} /> Audit Trail</TabsTrigger>
          <TabsTrigger value="emails" data-testid="tab-emails" className="gap-1.5 font-semibold"><Mail size={14} /> Notifications ({emails.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="documents">
          <DocumentsTab projectId={id} docs={docs} canModify={canSubmit} onChanged={load} />
        </TabsContent>

        <TabsContent value="checklist">
          <ChecklistTab findings={findings} onRespond={setRespondTo} />
        </TabsContent>

        <TabsContent value="activity">
          <div className="bg-white border border-gray-200 rounded-md divide-y divide-gray-100">
            {audit.length === 0 && <div className="p-8 text-center text-sm text-gray-500">No activity yet.</div>}
            {audit.map((a) => (
              <div key={a.id} className="px-5 py-3 flex items-start gap-4" data-testid="audit-entry">
                <div className="font-mono text-xs text-gray-400 w-36 shrink-0 pt-0.5">{a.timestamp?.slice(0, 19).replace("T", " ")}</div>
                <div>
                  <span className="text-sm font-semibold text-gray-900">{a.user_name}</span>
                  <span className="text-xs text-gray-500 uppercase tracking-wider ml-2">{a.role}</span>
                  <div className="text-sm text-gray-700"><span className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded mr-1.5">{a.action}</span>{a.details}</div>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="emails">
          <div className="space-y-3">
            {emails.length === 0 && <div className="text-sm text-gray-500 bg-white border border-gray-200 rounded-md p-8 text-center">Status emails will appear here when your submission progresses.</div>}
            {emails.map((e) => (
              <div key={e.id} className="bg-white border border-gray-200 rounded-md p-4" data-testid="email-entry">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-sm text-gray-900 flex items-center gap-2"><Mail size={14} className="text-gray-400" /> {e.subject}</div>
                  <span className="text-xs font-mono text-gray-400">{e.created_at?.slice(0, 16).replace("T", " ")}</span>
                </div>
                <div className="text-xs text-gray-500 mt-1">To: {e.to} · <span className="uppercase">{e.status}</span></div>
                <p className="text-sm text-gray-700 mt-2">{e.body}</p>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!respondTo} onOpenChange={(o) => !o && setRespondTo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading">Respond to finding</DialogTitle>
          </DialogHeader>
          <div className="text-sm text-gray-700 mb-1"><span className="font-mono text-xs text-gray-500">{respondTo?.clause_ref}</span> — {respondTo?.title}</div>
          <Textarea data-testid="respond-textarea" rows={4} value={responseText} onChange={(e) => setResponseText(e.target.value)} placeholder="Explain how this issue is addressed, or what clarification you are providing…" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRespondTo(null)} className="font-semibold">Cancel</Button>
            <Button onClick={respond} disabled={!responseText.trim()} data-testid="respond-submit-button" className="bg-gray-900 hover:bg-gray-800 text-white font-semibold">Send response</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
