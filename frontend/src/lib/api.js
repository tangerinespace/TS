import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export const api = axios.create({
  baseURL: `${BACKEND_URL}/api`,
  withCredentials: true,
});

export function formatApiErrorDetail(detail) {
  if (detail == null) return "Something went wrong. Please try again.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail
      .map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e)))
      .filter(Boolean)
      .join(" ");
  if (detail && typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

export function errMsg(e) {
  return formatApiErrorDetail(e?.response?.data?.detail) || e?.message || "Request failed";
}

export const STATUS_META = {
  pass: { label: "Pass", fr: "Conforme", bg: "bg-green-100", text: "text-green-700", border: "border-green-600", hex: "#16A34A" },
  fail: { label: "Fail", fr: "Non conforme", bg: "bg-red-100", text: "text-red-700", border: "border-red-600", hex: "#DC2626" },
  info_missing: { label: "Info Missing", fr: "Info manquante", bg: "bg-amber-100", text: "text-amber-700", border: "border-amber-600", hex: "#D97706" },
  uncertain: { label: "Uncertain", fr: "Incertain", bg: "bg-indigo-100", text: "text-indigo-700", border: "border-indigo-600", hex: "#4F46E5" },
};

export const PROJECT_STATUS_META = {
  draft: { label: "Draft", cls: "bg-gray-100 text-gray-700 border-gray-300" },
  submitted: { label: "Submitted", cls: "bg-blue-50 text-blue-700 border-blue-300" },
  in_review: { label: "In Review", cls: "bg-indigo-50 text-indigo-700 border-indigo-300" },
  revisions_requested: { label: "Revisions Requested", cls: "bg-amber-50 text-amber-700 border-amber-400" },
  approved: { label: "Recommended for Approval", cls: "bg-green-50 text-green-700 border-green-400" },
  rejected: { label: "Rejected", cls: "bg-red-50 text-red-700 border-red-400" },
};

export const BLUEPRINT_IMAGES = [
  "https://images.unsplash.com/photo-1721244654394-36a7bc2da288?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODh8MHwxfHNlYXJjaHwzfHxhcmNoaXRlY3R1cmFsJTIwYmx1ZXByaW50JTIwZmxhdHxlbnwwfHx8fDE3ODM0ODIzOTF8MA&ixlib=rb-4.1.0&q=85",
  "https://images.unsplash.com/photo-1721244654392-9c912a6eb236?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODh8MHwxfHNlYXJjaHwyfHxhcmNoaXRlY3R1cmFsJTIwYmx1ZXByaW50JTIwZmxhdHxlbnwwfHx8fDE3ODM0ODIzOTF8MA&ixlib=rb-4.1.0&q=85",
];
