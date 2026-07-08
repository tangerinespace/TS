import { useCallback, useEffect, useState } from "react";
import { BookOpen, Plus } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Switch } from "../components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../components/ui/dialog";

const EMPTY = { rule_id: "", municipality: "generic", category: "zoning", clause_ref: "", title: "", description: "", severity: "major", source: "", check_type: "numeric", field: "", operator: "lte", value: "", unit: "", doc_type: "" };

export default function AdminRules() {
  const { user } = useAuth();
  const [rules, setRules] = useState([]);
  const [meta, setMeta] = useState({ municipalities: [], doc_types: [] });
  const [muni, setMuni] = useState("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const isAdmin = user.role === "admin";

  const load = useCallback(() => {
    api.get("/rules", { params: muni === "all" ? {} : { municipality: muni } }).then(({ data }) => setRules(data));
  }, [muni]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get("/meta").then(({ data }) => setMeta(data)); }, []);

  const toggle = async (r, active) => {
    try {
      await api.put(`/rules/${r.id}/toggle`, { active });
      setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, active } : x)));
      toast.success(`${r.rule_id} ${active ? "activated" : "deactivated"} (new rule version applies to next runs)`);
    } catch (e) { toast.error(errMsg(e)); }
  };

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const create = async () => {
    const check = form.check_type === "numeric"
      ? { type: "numeric", field: form.field, operator: form.operator, value: parseFloat(form.value), unit: form.unit }
      : form.check_type === "doc_required"
        ? { type: "doc_required", doc_type: form.doc_type }
        : { type: "interpretive" };
    try {
      await api.post("/rules", {
        rule_id: form.rule_id, municipality: form.municipality, category: form.category,
        clause_ref: form.clause_ref, title: form.title, description: form.description,
        severity: form.severity, source: form.source, check,
      });
      toast.success("Rule published to library");
      setOpen(false);
      setForm(EMPTY);
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <div className="flex items-end justify-between mb-8">
        <div>
          <div className="label-caps mb-1">Digital code library</div>
          <h1 className="font-heading text-4xl font-black tracking-tight text-gray-900 flex items-center gap-3"><BookOpen size={30} /> Rule Library</h1>
          <p className="text-sm text-gray-600 mt-1.5">Versioned, machine-executable clauses across NBC, provincial codes, and municipal bylaws.</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={muni} onValueChange={setMuni}>
            <SelectTrigger className="w-56" data-testid="rules-municipality-filter"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All jurisdictions</SelectItem>
              {meta.municipalities.map((m) => <SelectItem key={m.code} value={m.code}>{m.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {isAdmin && (
            <Button onClick={() => setOpen(true)} data-testid="add-rule-button" className="bg-gray-900 hover:bg-gray-800 text-white font-semibold gap-1.5">
              <Plus size={15} /> New rule
            </Button>
          )}
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="label-caps">Rule / Clause</TableHead>
              <TableHead className="label-caps">Jurisdiction</TableHead>
              <TableHead className="label-caps">Category</TableHead>
              <TableHead className="label-caps">Logic</TableHead>
              <TableHead className="label-caps">Version</TableHead>
              <TableHead className="label-caps">Active</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rules.map((r) => (
              <TableRow key={r.id} data-testid={`rule-row-${r.rule_id}`}>
                <TableCell>
                  <div className="font-semibold text-sm text-gray-900">{r.title}</div>
                  <div className="text-xs font-mono text-gray-500">{r.rule_id} · {r.clause_ref}</div>
                </TableCell>
                <TableCell className="text-sm capitalize text-gray-700">{r.municipality}</TableCell>
                <TableCell className="text-sm capitalize text-gray-700">{r.category.replace(/_/g, " ")}</TableCell>
                <TableCell>
                  <span className="text-xs font-mono bg-gray-100 px-2 py-0.5 rounded text-gray-700">
                    {r.check?.type === "numeric" ? `${r.check.field} ${r.check.operator} ${r.check.value}${r.check.unit || ""}` : r.check?.type === "doc_required" ? `require doc: ${r.check.doc_type}` : "interpretive → human/LLM"}
                  </span>
                </TableCell>
                <TableCell className="text-xs font-mono text-gray-500">v{r.version} · {r.effective_date}</TableCell>
                <TableCell>
                  <Switch checked={r.active} disabled={!isAdmin} onCheckedChange={(v) => toggle(r, v)} data-testid={`rule-toggle-${r.rule_id}`} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="font-heading">Publish new rule</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="label-caps">Rule ID</Label><Input data-testid="rule-form-id" value={form.rule_id} onChange={(e) => set("rule_id", e.target.value)} className="mt-1" placeholder="TOR-XXX-1" /></div>
            <div><Label className="label-caps">Clause ref</Label><Input data-testid="rule-form-clause" value={form.clause_ref} onChange={(e) => set("clause_ref", e.target.value)} className="mt-1" /></div>
            <div>
              <Label className="label-caps">Jurisdiction</Label>
              <Select value={form.municipality} onValueChange={(v) => set("municipality", v)}>
                <SelectTrigger className="mt-1" data-testid="rule-form-municipality"><SelectValue /></SelectTrigger>
                <SelectContent>{meta.municipalities.map((m) => <SelectItem key={m.code} value={m.code}>{m.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="label-caps">Category</Label>
              <Select value={form.category} onValueChange={(v) => set("category", v)}>
                <SelectTrigger className="mt-1" data-testid="rule-form-category"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="zoning">Zoning</SelectItem>
                  <SelectItem value="building_code">Building code</SelectItem>
                  <SelectItem value="servicing">Servicing</SelectItem>
                  <SelectItem value="documents">Documents</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2"><Label className="label-caps">Title</Label><Input data-testid="rule-form-title" value={form.title} onChange={(e) => set("title", e.target.value)} className="mt-1" /></div>
            <div className="col-span-2"><Label className="label-caps">Description</Label><Textarea data-testid="rule-form-description" rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} className="mt-1" /></div>
            <div>
              <Label className="label-caps">Check type</Label>
              <Select value={form.check_type} onValueChange={(v) => set("check_type", v)}>
                <SelectTrigger className="mt-1" data-testid="rule-form-checktype"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="numeric">Numeric (deterministic)</SelectItem>
                  <SelectItem value="doc_required">Document required</SelectItem>
                  <SelectItem value="interpretive">Interpretive (human/LLM)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.check_type === "numeric" && (
              <>
                <div><Label className="label-caps">Field</Label><Input data-testid="rule-form-field" value={form.field} onChange={(e) => set("field", e.target.value)} className="mt-1 font-mono" placeholder="building_height_m" /></div>
                <div>
                  <Label className="label-caps">Operator</Label>
                  <Select value={form.operator} onValueChange={(v) => set("operator", v)}>
                    <SelectTrigger className="mt-1" data-testid="rule-form-operator"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="lte">≤ (max limit)</SelectItem>
                      <SelectItem value="gte">≥ (min requirement)</SelectItem>
                      <SelectItem value="eq">= equals</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div><Label className="label-caps">Value</Label><Input data-testid="rule-form-value" type="number" step="any" value={form.value} onChange={(e) => set("value", e.target.value)} className="mt-1 font-mono" /></div>
                <div><Label className="label-caps">Unit</Label><Input data-testid="rule-form-unit" value={form.unit} onChange={(e) => set("unit", e.target.value)} className="mt-1" placeholder="m" /></div>
              </>
            )}
            {form.check_type === "doc_required" && (
              <div>
                <Label className="label-caps">Document type</Label>
                <Select value={form.doc_type} onValueChange={(v) => set("doc_type", v)}>
                  <SelectTrigger className="mt-1" data-testid="rule-form-doctype"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{meta.doc_types.map((d) => <SelectItem key={d} value={d} className="capitalize">{d.replace(/_/g, " ")}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="font-semibold">Cancel</Button>
            <Button data-testid="rule-form-submit" disabled={!form.rule_id || !form.title} onClick={create} className="bg-gray-900 hover:bg-gray-800 text-white font-semibold">Publish rule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
