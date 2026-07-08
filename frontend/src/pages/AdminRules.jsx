import { useCallback, useEffect, useState } from "react";
import { BookOpen, Plus } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { RuleFormDialog } from "../components/rules/RuleFormDialog";
import { Button } from "../components/ui/button";
import { Switch } from "../components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";

export default function AdminRules() {
  const { user } = useAuth();
  const [rules, setRules] = useState([]);
  const [meta, setMeta] = useState({ municipalities: [], doc_types: [] });
  const [muni, setMuni] = useState("all");
  const [open, setOpen] = useState(false);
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

      <RuleFormDialog open={open} onOpenChange={setOpen} meta={meta} onCreated={load} />
    </div>
  );
}
