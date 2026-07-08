import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Upload, FileText, Box, Send, Download, History, Mail, MessageSquare, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../lib/api";
import { FindingBadge, ProjectBadge, ConfidenceBar } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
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
  const [docType, setDocType] = useState("site_plan");
  const [docTypes, setDocTypes] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [respondTo, setRespondTo] = useState(null);
  const [responseText, setResponseText] = useState("");
  const fileRef = useRef();

  const load = useCallback(() => {
    api.get(`/projects/${id}`).then(({ data }) => setProject(data)).catch((e) => toast.error(errMsg(e)));
    api.get(`/projects/${id}/documents`).then(({ data }) => setDocs(data));
    api.get(`/projects/${id}/findings`).then(({ data }) => setFindings(data));
    api.get(`/projects/${id}/audit`).then(({ data }) => setAudit(data));
    api.get(`/projects/${id}/emails`).then(({ data }) => setEmails(data));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("doc_type", docType);
    try {
      await api.post(`/projects/${id}/documents`, fd);
      toast.success(`${file.name} uploaded and processed`);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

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

  const removeDoc = async (d) => {
    try {
      await api.delete(`/documents/${d.id}`);
      toast.success("Document removed");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  useEffect(() => {
    api.get("/meta").then(({ data }) => setDocTypes(data.doc_types));
  }, []);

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
          <div className="bg-white border border-gray-200 rounded-md p-5 mb-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-56">
                <div className="label-caps mb-1.5">Document type</div>
                <Select value={docType} onValueChange={setDocType}>
                  <SelectTrigger data-testid="upload-doctype-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {docTypes.map((d) => <SelectItem key={d} value={d} className="capitalize">{d.replace(/_/g, " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <input ref={fileRef} type="file" accept=".pdf,.dwg,.dxf,.ifc,.docx,.xlsx,.jpg,.jpeg,.png" className="hidden" onChange={(e) => upload(e.target.files[0])} data-testid="upload-file-input" />
              <Button onClick={() => fileRef.current?.click()} disabled={uploading} data-testid="upload-file-button" className="bg-gray-900 hover:bg-gray-800 text-white gap-1.5 font-semibold">
                {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                {uploading ? "Extracting…" : "Upload file"}
              </Button>
              <span className="text-xs text-gray-500">PDF · DWG · DXF · IFC · images — max 50 MB. PDF text and IFC metadata are extracted automatically.</span>
            </div>
          </div>
          <div className="space-y-3">
            {docs.length === 0 && <div className="text-sm text-gray-500 bg-white border border-gray-200 rounded-md p-8 text-center">No documents uploaded yet. A site plan, floor plans and elevations are typically required.</div>}
            {docs.map((d) => {
              const ex = d.extraction || {};
              return (
                <div key={d.id} className="bg-white border border-gray-200 rounded-md p-4" data-testid={`document-card-${d.id}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {d.ext === "ifc" ? <Box size={18} className="text-indigo-600 mt-0.5" /> : <FileText size={18} className="text-gray-500 mt-0.5" />}
                      <div>
                        <div className="font-semibold text-sm text-gray-900">{d.filename}</div>
                        <div className="text-xs text-gray-500 capitalize">{d.doc_type?.replace(/_/g, " ")} · {(d.size / 1024).toFixed(0)} KB · Rev {d.revision} · by {d.uploaded_by}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-mono px-2 py-0.5 rounded border ${ex.status === "extracted" ? "bg-green-50 text-green-700 border-green-300" : ex.status === "error" ? "bg-red-50 text-red-700 border-red-300" : "bg-gray-50 text-gray-600 border-gray-300"}`}>
                        {ex.status || "registered"}
                      </span>
                      {canSubmit && (
                        <button onClick={() => removeDoc(d)} className="text-gray-400 hover:text-red-600 transition-colors" data-testid={`delete-doc-${d.id}`}><Trash2 size={15} /></button>
                      )}
                    </div>
                  </div>
                  {ex.status === "extracted" && (
                    <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {ex.title_block && Object.keys(ex.title_block).length > 0 && (
                        <div>
                          <div className="label-caps mb-1">Title block</div>
                          {Object.entries(ex.title_block).map(([k, v]) => (
                            <div key={k} className="flex gap-2"><span className="text-gray-500 capitalize w-28">{k.replace(/_/g, " ")}</span><span className="font-mono text-gray-800">{v}</span></div>
                          ))}
                        </div>
                      )}
                      {ex.counts && (
                        <div>
                          <div className="label-caps mb-1">IFC model ({ex.schema})</div>
                          <div className="font-mono text-gray-800">{Object.entries(ex.counts).map(([k, v]) => `${k}: ${v}`).join(" · ")}</div>
                        </div>
                      )}
                      {ex.numeric_fields && Object.keys(ex.numeric_fields).length > 0 && (
                        <div>
                          <div className="label-caps mb-1">Extracted values</div>
                          {Object.entries(ex.numeric_fields).map(([k, v]) => (
                            <div key={k} className="flex gap-2"><span className="text-gray-500 capitalize w-40">{k.replace(/_/g, " ")}</span><span className="font-mono text-gray-800">{v}</span></div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {ex.note && <div className="mt-2 text-xs text-amber-700">{ex.note}</div>}
                </div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="checklist">
          {findings.length === 0 ? (
            <div className="text-sm text-gray-500 bg-white border border-gray-200 rounded-md p-8 text-center">Submit your package to run the automated compliance screening.</div>
          ) : (
            <div className="space-y-3">
              {findings.map((f) => (
                <div key={f.id} className={`bg-white border rounded-md p-4 ${f.status === "pass" ? "border-gray-200" : "border-l-4 " + (f.status === "fail" ? "border-l-red-600 border-gray-200" : f.status === "info_missing" ? "border-l-amber-600 border-gray-200" : "border-l-indigo-600 border-gray-200")}`} data-testid={`checklist-finding-${f.rule_id}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <FindingBadge status={f.status} />
                        <span className="font-semibold text-sm text-gray-900">{f.title}</span>
                      </div>
                      <div className="text-xs font-mono text-gray-500 mt-1">{f.clause_ref}</div>
                    </div>
                    {f.status !== "pass" && (
                      <Button variant="outline" size="sm" className="font-semibold text-xs" data-testid={`respond-button-${f.rule_id}`} onClick={() => setRespondTo(f)}>
                        {f.applicant_response ? "Update response" : "Respond"}
                      </Button>
                    )}
                  </div>
                  <p className="text-sm text-gray-700 mt-2">{f.explanation}</p>
                  {f.recommended_action && <p className="text-xs text-gray-600 mt-1.5"><span className="font-semibold">Next step:</span> {typeof f.recommended_action === "string" ? f.recommended_action : JSON.stringify(f.recommended_action)}</p>}
                  {f.applicant_response && (
                    <div className="mt-2 bg-gray-50 border border-gray-200 rounded-md px-3 py-2 text-xs text-gray-700">
                      <span className="font-semibold">Your response:</span> {f.applicant_response.text}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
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
