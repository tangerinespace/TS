import { FindingBadge } from "../StatusBadge";
import { Button } from "../ui/button";

const borderFor = (status) =>
  status === "pass" ? "border-gray-200"
    : "border-l-4 border-gray-200 " + (status === "fail" ? "border-l-red-600" : status === "info_missing" ? "border-l-amber-600" : "border-l-indigo-600");

export const ChecklistTab = ({ findings, onRespond }) => {
  if (findings.length === 0) {
    return <div className="text-sm text-gray-500 bg-white border border-gray-200 rounded-md p-8 text-center">Submit your package to run the automated compliance screening.</div>;
  }
  return (
    <div className="space-y-3">
      {findings.map((f) => (
        <div key={f.id} className={`bg-white border rounded-md p-4 ${borderFor(f.status)}`} data-testid={`checklist-finding-${f.rule_id}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <FindingBadge status={f.status} />
                <span className="font-semibold text-sm text-gray-900">{f.title}</span>
              </div>
              <div className="text-xs font-mono text-gray-500 mt-1">{f.clause_ref}</div>
            </div>
            {f.status !== "pass" && (
              <Button variant="outline" size="sm" className="font-semibold text-xs" data-testid={`respond-button-${f.rule_id}`} onClick={() => onRespond(f)}>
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
  );
};
