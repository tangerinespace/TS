import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Switch } from "../components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";

const OCCUPANCIES = [
  { v: "residential", l: "Residential (Group C)" },
  { v: "detached_dwelling", l: "Detached Dwelling" },
  { v: "semi_detached", l: "Semi-Detached" },
  { v: "townhouse", l: "Townhouse" },
  { v: "small_business", l: "Small Business (D/E)" },
  { v: "assembly", l: "Assembly (Group A)" },
  { v: "care", l: "Care / Institutional (Group B)" },
  { v: "apartment_large", l: "Large Apartment" },
  { v: "industrial_large", l: "Industrial (Group F)" },
];

const NUM_FIELDS = [
  ["storeys", "Storeys", ""],
  ["building_height_m", "Building height", "m"],
  ["building_area_m2", "Building area", "m²"],
  ["dwelling_units", "Dwelling units", ""],
  ["ceiling_height_m", "Min. ceiling height", "m"],
  ["lot_area_m2", "Lot area", "m²"],
  ["lot_coverage_percent", "Lot coverage", "%"],
  ["front_setback_m", "Front setback", "m"],
  ["side_setback_m", "Side setback", "m"],
  ["rear_setback_m", "Rear setback", "m"],
  ["parking_spaces", "Parking spaces", ""],
];

export default function Intake() {
  const navigate = useNavigate();
  const [meta, setMeta] = useState({ municipalities: [], permit_streams: [] });
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [info, setInfo] = useState({ name: "", address: "", municipality: "", permit_type: "", description: "" });
  const [data, setData] = useState({ occupancy: "", has_secondary_suite: false });

  useEffect(() => {
    api.get("/meta").then(({ data }) => setMeta(data));
  }, []);

  const setD = (k, v) => setData((d) => ({ ...d, [k]: v }));

  const create = async () => {
    setSaving(true);
    try {
      const numData = {};
      for (const [k] of NUM_FIELDS) if (data[k] !== undefined && data[k] !== "") numData[k] = parseFloat(data[k]);
      const payload = { ...info, data: { ...numData, occupancy: data.occupancy, has_secondary_suite: data.has_secondary_suite } };
      const { data: project } = await api.post("/projects", payload);
      toast.success("Project created. Upload documents next.");
      navigate(`/projects/${project.id}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const steps = ["Project Information", "Building & Site Data", "Review & Create"];
  const canNext = step === 0 ? info.name && info.address && info.municipality && info.permit_type : true;

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <div className="label-caps mb-1">Project intake wizard</div>
      <h1 className="font-heading text-4xl font-black tracking-tight text-gray-900 mb-8">New Permit Submission</h1>

      <div className="flex items-center gap-0 mb-10">
        {steps.map((s, i) => (
          <div key={s} className="flex items-center flex-1 last:flex-none">
            <div className="flex items-center gap-2">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border-2 ${i < step ? "bg-gray-900 border-gray-900 text-white" : i === step ? "border-gray-900 text-gray-900" : "border-gray-300 text-gray-400"}`}>
                {i < step ? <Check size={13} /> : i + 1}
              </div>
              <span className={`text-sm font-semibold hidden sm:block ${i === step ? "text-gray-900" : "text-gray-400"}`}>{s}</span>
            </div>
            {i < steps.length - 1 && <div className={`flex-1 h-px mx-3 ${i < step ? "bg-gray-900" : "bg-gray-300"}`} />}
          </div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-md p-8">
        {step === 0 && (
          <div className="space-y-5">
            <div>
              <Label className="label-caps">Project name *</Label>
              <Input data-testid="intake-name-input" value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} className="mt-1.5" placeholder="e.g. Two-Storey Detached Dwelling — 42 Elm St" />
            </div>
            <div>
              <Label className="label-caps">Site address *</Label>
              <Input data-testid="intake-address-input" value={info.address} onChange={(e) => setInfo({ ...info, address: e.target.value })} className="mt-1.5" placeholder="42 Elm Street" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <Label className="label-caps">Municipality *</Label>
                <Select value={info.municipality} onValueChange={(v) => setInfo({ ...info, municipality: v })}>
                  <SelectTrigger data-testid="intake-municipality-select" className="mt-1.5"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    {meta.municipalities.map((m) => <SelectItem key={m.code} value={m.code}>{m.name} ({m.province})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="label-caps">Permit stream *</Label>
                <Select value={info.permit_type} onValueChange={(v) => setInfo({ ...info, permit_type: v })}>
                  <SelectTrigger data-testid="intake-permit-select" className="mt-1.5"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    {meta.permit_streams.map((p) => <SelectItem key={p.code} value={p.code}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="label-caps">Description</Label>
              <Textarea data-testid="intake-description-input" value={info.description} onChange={(e) => setInfo({ ...info, description: e.target.value })} className="mt-1.5" rows={3} placeholder="Scope of work…" />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6">
            <p className="text-sm text-gray-600">Declared values are cross-checked against values extracted from your drawings and BIM model. Leave blank if unknown — checks will report “Information Not Available”.</p>
            <div>
              <Label className="label-caps">Major occupancy</Label>
              <Select value={data.occupancy} onValueChange={(v) => setD("occupancy", v)}>
                <SelectTrigger data-testid="intake-occupancy-select" className="mt-1.5"><SelectValue placeholder="Select occupancy" /></SelectTrigger>
                <SelectContent>
                  {OCCUPANCIES.map((o) => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {NUM_FIELDS.map(([k, l, u]) => (
                <div key={k}>
                  <Label className="label-caps">{l}{u ? ` (${u})` : ""}</Label>
                  <Input data-testid={`intake-field-${k}`} type="number" step="any" value={data[k] ?? ""} onChange={(e) => setD(k, e.target.value)} className="mt-1.5 font-mono" />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border border-gray-200 rounded-md px-4 py-3">
              <div>
                <div className="text-sm font-semibold text-gray-900">Secondary suite proposed</div>
                <div className="text-xs text-gray-500">Triggers additional zoning permission checks</div>
              </div>
              <Switch data-testid="intake-secondary-suite-switch" checked={data.has_secondary_suite} onCheckedChange={(v) => setD("has_secondary_suite", v)} />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="font-heading text-lg font-bold text-gray-900">Confirm submission details</h3>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div><dt className="label-caps">Project</dt><dd className="text-gray-900 font-semibold mt-0.5">{info.name}</dd></div>
              <div><dt className="label-caps">Address</dt><dd className="text-gray-900 mt-0.5">{info.address}</dd></div>
              <div><dt className="label-caps">Municipality</dt><dd className="text-gray-900 capitalize mt-0.5">{info.municipality}</dd></div>
              <div><dt className="label-caps">Permit stream</dt><dd className="text-gray-900 capitalize mt-0.5">{info.permit_type.replace(/_/g, " ")}</dd></div>
              <div><dt className="label-caps">Occupancy</dt><dd className="text-gray-900 mt-0.5">{data.occupancy || "—"}</dd></div>
              <div><dt className="label-caps">Storeys / Area / Height</dt><dd className="text-gray-900 font-mono mt-0.5">{data.storeys || "—"} / {data.building_area_m2 || "—"} m² / {data.building_height_m || "—"} m</dd></div>
            </dl>
            <p className="text-xs text-gray-500 border-t border-gray-200 pt-4">
              After creating the project you will upload drawings (PDF), BIM models (IFC) and supporting documents, then submit for automated compliance screening.
            </p>
          </div>
        )}

        <div className="flex justify-between mt-8 pt-6 border-t border-gray-200">
          <Button variant="outline" data-testid="intake-back-button" disabled={step === 0} onClick={() => setStep(step - 1)} className="gap-2 font-semibold">
            <ArrowLeft size={15} /> Back
          </Button>
          {step < 2 ? (
            <Button data-testid="intake-next-button" disabled={!canNext} onClick={() => setStep(step + 1)} className="bg-gray-900 hover:bg-gray-800 text-white gap-2 font-semibold">
              Next <ArrowRight size={15} />
            </Button>
          ) : (
            <Button data-testid="intake-create-button" disabled={saving} onClick={create} className="bg-gray-900 hover:bg-gray-800 text-white gap-2 font-semibold">
              {saving ? "Creating…" : "Create project"} <Check size={15} />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
