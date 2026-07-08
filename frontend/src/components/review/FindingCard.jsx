import { useEffect, useState } from "react";
import { ThumbsUp, PenLine, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, STATUS_META } from "../../lib/api";
import { FindingBadge, ConfidenceBar } from "../StatusBadge";
import { Button } from "../ui/button";

export const FindingCard = ({ f, onAction, expanded, onToggle }) => {
  const [comments, setComments] = useState(null);
  const [commentText, setCommentText] = useState("");

  useEffect(() => {
    if (expanded && comments === null) api.get(`/findings/${f.id}/comments`).then(({ data }) => setComments(data));
  }, [expanded, comments, f.id]);

  const addComment = async () => {
    try {
      const { data } = await api.post(`/findings/${f.id}/comments`, { text: commentText });
      setComments([...(comments || []), data]);
      setCommentText("");
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className={`border rounded-md bg-white border-l-4 ${STATUS_META[f.status]?.border.replace("border-", "border-l-")} border-gray-200`} data-testid={`finding-card-${f.rule_id}`}>
      <button onClick={onToggle} className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors" data-testid={`finding-toggle-${f.rule_id}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FindingBadge status={f.status} />
            <span className="font-semibold text-sm text-gray-900 truncate">{f.title}</span>
          </div>
          <ConfidenceBar value={f.confidence ?? 1} />
        </div>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-xs font-mono text-gray-500">{f.clause_ref}</span>
          <span className="text-[10px] uppercase tracking-wider text-gray-400">{f.engine === "llm_assisted" ? "LLM-assisted" : "Deterministic"}</span>
          {f.reviewer_status !== "pending" && <span className="text-[10px] uppercase tracking-wider font-bold text-blue-700">{f.reviewer_status} by {f.reviewed_by}</span>}
        </div>
      </button>
      {expanded && (
        <div className="px-4 pb-4 border-t border-gray-100 pt-3 space-y-3">
          <p className="text-sm text-gray-700">{f.explanation}</p>
          {f.evidence?.length > 0 && (
            <div className="bg-gray-50 border border-gray-200 rounded-md p-3">
              <div className="label-caps mb-1.5">Evidence</div>
              {f.evidence.map((e) => (
                <div key={`${e.field}-${e.source}`} className="flex gap-2 text-xs font-mono text-gray-800">
                  <span className="text-gray-500 w-40 truncate">{e.field}</span>
                  <span>{String(e.value)} {e.unit}</span>
                  <span className="text-gray-400">← {e.source}</span>
                </div>
              ))}
            </div>
          )}
          {f.needed_info && <p className="text-xs text-gray-600"><span className="font-semibold">Needed info:</span> {typeof f.needed_info === "string" ? f.needed_info : JSON.stringify(f.needed_info)}</p>}
          {f.recommended_action && <p className="text-xs text-gray-600"><span className="font-semibold">Recommended action:</span> {typeof f.recommended_action === "string" ? f.recommended_action : JSON.stringify(f.recommended_action)}</p>}
          {f.override_rationale && <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded px-2.5 py-1.5"><span className="font-semibold">Override rationale:</span> {f.override_rationale} (was: {f.original_status})</p>}
          {f.applicant_response && <p className="text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded px-2.5 py-1.5"><span className="font-semibold">Applicant response:</span> {f.applicant_response.text}</p>}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="gap-1.5 text-xs font-semibold" data-testid={`accept-finding-${f.rule_id}`} disabled={f.reviewer_status === "accepted"} onClick={() => onAction(f, "accept")}>
              <ThumbsUp size={13} /> Accept
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs font-semibold" data-testid={`override-finding-${f.rule_id}`} onClick={() => onAction(f, "override")}>
              <PenLine size={13} /> Override
            </Button>
          </div>
          <div className="pt-2 border-t border-gray-100">
            <div className="label-caps mb-2 flex items-center gap-1.5"><MessageSquare size={11} /> Comments ({comments?.length || 0})</div>
            {(comments || []).map((c) => (
              <div key={c.id} className="text-xs mb-1.5"><span className="font-semibold text-gray-900">{c.user_name}</span> <span className="text-gray-400 uppercase text-[10px]">{c.role}</span> — <span className="text-gray-700">{c.text}</span></div>
            ))}
            <div className="flex gap-2 mt-2">
              <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Add comment…" data-testid={`comment-input-${f.rule_id}`}
                className="flex-1 border border-gray-300 rounded-md px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600" />
              <Button size="sm" variant="outline" className="text-xs font-semibold" data-testid={`comment-submit-${f.rule_id}`} disabled={!commentText.trim()} onClick={addComment}>Post</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
