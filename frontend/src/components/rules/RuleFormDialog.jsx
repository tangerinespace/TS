import { useState } from "react";
import { toast } from "sonner";
import { api, errMsg } from "../../lib/api";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";

const EMPTY = { rule_id: "", municipality: "generic", category: "zoning", clause_ref: "", title: "", description: "", severity: "major", source: "", check_type: "numeric", field: "", operator: "lte", value: "", unit: "", doc_type: "" };

const buildCheck = (form) => {
  if (form.check_type === "numeric") return { type: "numeric", field: form.field, operator: form.operator, value: parseFloat(form.value), unit: form.unit };
  if (form.check_type === "doc_required") return { type: "doc_required", doc_type: form.doc_type };
  return { type: "interpretive" };
};

export const RuleFormDialog = ({ open, onOpenChange, meta, onCreated }) => {
  const [form, setForm] = useState(EMPTY);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const create = async () => {
    try {
      await api.post("/rules", {
        rule_id: form.rule_id, municipality: form.municipality, category: form.category,
        clause_ref: form.clause_ref, title: form.title, description: form.description,
        severity: form.severity, source: form.source, check: buildCheck(form),
      });
      toast.success("Rule published to library");
      onOpenChange(false);
      setForm(EMPTY);
      onCreated();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
          <Button variant="outline" onClick={() => onOpenChange(false)} className="font-semibold">Cancel</Button>
          <Button data-testid="rule-form-submit" disabled={!form.rule_id || !form.title} onClick={create} className="bg-gray-900 hover:bg-gray-800 text-white font-semibold">Publish rule</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
