import { ConfidenceBar } from "../StatusBadge";
import { Button } from "../ui/button";

export const ClassificationPanel = ({ cls, onConfirm }) => (
  <div className="p-5 border-b border-gray-200">
    <div className="flex items-center justify-between mb-3">
      <span className="label-caps">Building classification</span>
      {cls && <ConfidenceBar value={cls.confidence || 0} />}
    </div>
    {cls ? (
      <>
        <div className="font-heading font-bold text-gray-900">{cls.label || "Undetermined"}</div>
        <p className="text-xs text-gray-600 mt-1">{cls.rationale}</p>
        {cls.factors?.length > 0 && (
          <div className="mt-2 space-y-1">
            {cls.factors.map((f) => (
              <div key={f.factor} className="text-xs flex gap-2">
                <span className="font-mono text-gray-500 w-32 shrink-0">{f.factor}</span>
                <span className="text-gray-800">{f.value} — {f.evaluation}</span>
              </div>
            ))}
          </div>
        )}
        {cls.status !== "confirmed" && (
          <div className="flex gap-2 mt-3">
            <Button size="sm" variant="outline" className="text-xs font-semibold" data-testid="confirm-part9-button" onClick={() => onConfirm("part9")}>Confirm Part 9</Button>
            <Button size="sm" variant="outline" className="text-xs font-semibold" data-testid="confirm-part3-button" onClick={() => onConfirm("part3")}>Confirm Part 3</Button>
          </div>
        )}
        {cls.status === "confirmed" && <div className="text-xs text-green-700 font-semibold mt-2">✓ Confirmed by {cls.confirmed_by}</div>}
      </>
    ) : (
      <p className="text-xs text-gray-500">Not yet classified — run analysis.</p>
    )}
  </div>
);
