import { useEffect, useRef, useState } from "react";
import { Upload, FileText, Box, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../../lib/api";
import { Button } from "../ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";

const DocumentCard = ({ doc, canModify, onDelete }) => {
  const ex = doc.extraction || {};
  return (
    <div className="bg-white border border-gray-200 rounded-md p-4" data-testid={`document-card-${doc.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {doc.ext === "ifc" ? <Box size={18} className="text-indigo-600 mt-0.5" /> : <FileText size={18} className="text-gray-500 mt-0.5" />}
          <div>
            <div className="font-semibold text-sm text-gray-900">{doc.filename}</div>
            <div className="text-xs text-gray-500 capitalize">{doc.doc_type?.replace(/_/g, " ")} · {(doc.size / 1024).toFixed(0)} KB · Rev {doc.revision} · by {doc.uploaded_by}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-mono px-2 py-0.5 rounded border ${ex.status === "extracted" ? "bg-green-50 text-green-700 border-green-300" : ex.status === "error" ? "bg-red-50 text-red-700 border-red-300" : "bg-gray-50 text-gray-600 border-gray-300"}`}>
            {ex.status || "registered"}
          </span>
          {canModify && (
            <button onClick={() => onDelete(doc)} className="text-gray-400 hover:text-red-600 transition-colors" data-testid={`delete-doc-${doc.id}`}><Trash2 size={15} /></button>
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
};

export const DocumentsTab = ({ projectId, docs, canModify, onChanged }) => {
  const [docTypes, setDocTypes] = useState([]);
  const [docType, setDocType] = useState("site_plan");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef();

  useEffect(() => {
    api.get("/meta").then(({ data }) => setDocTypes(data.doc_types));
  }, []);

  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("doc_type", docType);
    try {
      await api.post(`/projects/${projectId}/documents`, fd);
      toast.success(`${file.name} uploaded and processed`);
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removeDoc = async (d) => {
    try {
      await api.delete(`/documents/${d.id}`);
      toast.success("Document removed");
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <>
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
        {docs.map((d) => <DocumentCard key={d.id} doc={d} canModify={canModify} onDelete={removeDoc} />)}
      </div>
    </>
  );
};
