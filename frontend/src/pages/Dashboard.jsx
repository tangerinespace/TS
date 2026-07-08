import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Plus, FolderOpen, CheckCircle2, XCircle, AlertTriangle, HelpCircle, BookOpen } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { ProjectBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";

const StatCard = ({ label, value, icon: Icon, accent }) => (
  <div className="bg-white border border-gray-200 rounded-md p-5" data-testid={`stat-card-${label.toLowerCase().replace(/\s+/g, "-")}`}>
    <div className="flex items-center justify-between mb-3">
      <span className="label-caps">{label}</span>
      <Icon size={16} className={accent} />
    </div>
    <div className="font-heading text-3xl font-black text-gray-900">{value}</div>
  </div>
);

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [projects, setProjects] = useState([]);

  useEffect(() => {
    api.get("/stats/dashboard").then(({ data }) => setStats(data)).catch(() => {});
    api.get("/projects").then(({ data }) => setProjects(data)).catch(() => {});
  }, []);

  const isReviewer = user.role === "reviewer" || user.role === "admin";
  const ft = stats?.finding_totals || {};

  const openProject = (p) => navigate(isReviewer ? `/review/${p.id}` : `/projects/${p.id}`);

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <div className="flex items-end justify-between mb-8">
        <div>
          <div className="label-caps mb-1">{isReviewer ? "Reviewer queue" : "Applicant portal"}</div>
          <h1 className="font-heading text-4xl font-black tracking-tight text-gray-900">
            {isReviewer ? "Review Dashboard" : "My Submissions"}
          </h1>
        </div>
        <div className="flex gap-2">
          {user.role === "applicant" && (
            <Link to="/intake">
              <Button data-testid="new-submission-button" className="bg-gray-900 hover:bg-gray-800 text-white font-semibold gap-2">
                <Plus size={16} /> New Submission
              </Button>
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-10">
        <StatCard label="Projects" value={stats?.projects_total ?? "—"} icon={FolderOpen} accent="text-gray-500" />
        <StatCard label="Pass" value={ft.pass ?? 0} icon={CheckCircle2} accent="text-green-600" />
        <StatCard label="Fail" value={ft.fail ?? 0} icon={XCircle} accent="text-red-600" />
        <StatCard label="Info Missing" value={ft.info_missing ?? 0} icon={AlertTriangle} accent="text-amber-600" />
        <StatCard label="Uncertain" value={ft.uncertain ?? 0} icon={HelpCircle} accent="text-indigo-600" />
        <StatCard label="Active Rules" value={stats?.active_rules ?? "—"} icon={BookOpen} accent="text-gray-500" />
      </div>

      <div className="bg-white border border-gray-200 rounded-md">
        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="font-heading text-lg font-bold text-gray-900">{isReviewer ? "Submission Queue" : "Projects"}</h2>
          <span className="text-xs font-mono text-gray-500">{projects.length} record(s)</span>
        </div>
        {projects.length === 0 ? (
          <div className="p-12 text-center">
            <FolderOpen size={32} className="mx-auto text-gray-300 mb-3" />
            <p className="text-gray-600 text-sm mb-4">No submissions yet.</p>
            {user.role === "applicant" && (
              <Link to="/intake">
                <Button data-testid="empty-state-new-submission" variant="outline" className="font-semibold">Start a new permit submission</Button>
              </Link>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="label-caps">Project</TableHead>
                <TableHead className="label-caps">Municipality</TableHead>
                <TableHead className="label-caps">Permit Stream</TableHead>
                <TableHead className="label-caps">Classification</TableHead>
                <TableHead className="label-caps">Findings</TableHead>
                <TableHead className="label-caps">Status</TableHead>
                <TableHead className="label-caps">Rev</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.map((p) => {
                const fc = p.finding_counts || {};
                return (
                  <TableRow key={p.id} onClick={() => openProject(p)} className="cursor-pointer hover:bg-gray-50" data-testid={`project-row-${p.id}`}>
                    <TableCell>
                      <div className="font-semibold text-gray-900">{p.name}</div>
                      <div className="text-xs text-gray-500">{p.address}</div>
                    </TableCell>
                    <TableCell className="text-sm text-gray-700 capitalize">{p.municipality}</TableCell>
                    <TableCell className="text-sm text-gray-700 capitalize">{p.permit_type?.replace(/_/g, " ")}</TableCell>
                    <TableCell className="text-sm text-gray-700">{p.classification?.label?.split(" - ")[0] || "—"}</TableCell>
                    <TableCell>
                      <div className="flex gap-2 font-mono text-xs">
                        <span className="text-green-700">{fc.pass || 0}✓</span>
                        <span className="text-red-700">{fc.fail || 0}✗</span>
                        <span className="text-amber-700">{fc.info_missing || 0}!</span>
                        <span className="text-indigo-700">{fc.uncertain || 0}?</span>
                      </div>
                    </TableCell>
                    <TableCell><ProjectBadge status={p.status} /></TableCell>
                    <TableCell className="font-mono text-xs text-gray-500">R{p.revision_number}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
