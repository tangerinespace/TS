import { CheckCircle2, XCircle, AlertTriangle, HelpCircle } from "lucide-react";
import { STATUS_META, PROJECT_STATUS_META } from "../lib/api";

const ICONS = { pass: CheckCircle2, fail: XCircle, info_missing: AlertTriangle, uncertain: HelpCircle };

export const FindingBadge = ({ status }) => {
  const meta = STATUS_META[status] || STATUS_META.uncertain;
  const Icon = ICONS[status] || HelpCircle;
  return (
    <span
      data-testid={`finding-badge-${status}`}
      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 border ${meta.bg} ${meta.text} ${meta.border}`}
    >
      <Icon size={12} strokeWidth={2.5} />
      {meta.label}
    </span>
  );
};

export const ProjectBadge = ({ status }) => {
  const meta = PROJECT_STATUS_META[status] || PROJECT_STATUS_META.draft;
  return (
    <span data-testid={`project-badge-${status}`} className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider inline-flex items-center border ${meta.cls}`}>
      {meta.label}
    </span>
  );
};

export const ConfidenceBar = ({ value }) => (
  <div className="flex items-center gap-2" data-testid="confidence-bar">
    <div className="h-1.5 w-20 bg-gray-200 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full ${value >= 0.8 ? "bg-green-600" : value >= 0.5 ? "bg-amber-500" : "bg-red-500"}`}
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </div>
    <span className="text-xs font-mono text-gray-500">{Math.round(value * 100)}%</span>
  </div>
);
