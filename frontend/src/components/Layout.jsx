import { useEffect, useState } from "react";
import { Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import { Bell, LogOut, Landmark, Plus, BookOpen, LayoutDashboard, Languages } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

const T = {
  en: { dashboard: "Dashboard", newSubmission: "New Submission", rules: "Rule Library", signOut: "Sign out", notifications: "Notifications", none: "No notifications yet" },
  fr: { dashboard: "Tableau de bord", newSubmission: "Nouvelle demande", rules: "Bibliothèque de règles", signOut: "Déconnexion", notifications: "Notifications", none: "Aucune notification" },
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [lang, setLang] = useState("en");
  const [notifs, setNotifs] = useState([]);
  const t = T[lang];

  useEffect(() => {
    if (user) api.get("/notifications").then(({ data }) => setNotifs(data)).catch(() => {});
  }, [user, location.pathname]);

  const unread = notifs.filter((n) => !n.read).length;

  const markRead = async (n) => {
    if (!n.read) {
      await api.post(`/notifications/${n.id}/read`).catch(() => {});
      setNotifs((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    }
    if (n.project_id) navigate(user.role === "applicant" ? `/projects/${n.project_id}` : `/review/${n.project_id}`);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-40 bg-white border-b border-gray-200">
        <div className="px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <Link to="/dashboard" className="flex items-center gap-2.5" data-testid="header-brand-link">
              <div className="w-8 h-8 bg-gray-900 rounded-md flex items-center justify-center">
                <Landmark size={16} className="text-white" />
              </div>
              <div>
                <span className="font-heading font-black text-gray-900 text-lg tracking-tight">PermitIQ</span>
                <span className="hidden md:inline text-[10px] uppercase tracking-[0.2em] text-gray-500 ml-2">Municipal Compliance Review</span>
              </div>
            </Link>
            <nav className="hidden md:flex items-center gap-1">
              <Link to="/dashboard" data-testid="nav-dashboard-link">
                <Button variant="ghost" size="sm" className="text-gray-700 font-semibold gap-1.5">
                  <LayoutDashboard size={15} /> {t.dashboard}
                </Button>
              </Link>
              {user?.role === "applicant" && (
                <Link to="/intake" data-testid="nav-intake-link">
                  <Button variant="ghost" size="sm" className="text-gray-700 font-semibold gap-1.5">
                    <Plus size={15} /> {t.newSubmission}
                  </Button>
                </Link>
              )}
              {(user?.role === "admin" || user?.role === "reviewer") && (
                <Link to="/rules" data-testid="nav-rules-link">
                  <Button variant="ghost" size="sm" className="text-gray-700 font-semibold gap-1.5">
                    <BookOpen size={15} /> {t.rules}
                  </Button>
                </Link>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              data-testid="lang-toggle-button"
              className="text-gray-500 gap-1.5 font-mono text-xs"
              onClick={() => setLang(lang === "en" ? "fr" : "en")}
            >
              <Languages size={15} /> {lang.toUpperCase()}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="relative text-gray-600" data-testid="notifications-trigger">
                  <Bell size={17} />
                  {unread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center" data-testid="notifications-unread-count">
                      {unread}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-96">
                <DropdownMenuLabel className="label-caps">{t.notifications}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {notifs.length === 0 && <div className="p-4 text-sm text-gray-500">{t.none}</div>}
                {notifs.slice(0, 8).map((n) => (
                  <DropdownMenuItem key={n.id} onClick={() => markRead(n)} className="flex flex-col items-start gap-0.5 cursor-pointer py-2.5" data-testid="notification-item">
                    <div className="flex items-center gap-2 w-full">
                      {!n.read && <span className="w-1.5 h-1.5 bg-blue-600 rounded-full shrink-0" />}
                      <span className="font-semibold text-sm text-gray-900 truncate">{n.title}</span>
                    </div>
                    <span className="text-xs text-gray-500 line-clamp-2">{n.message}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2" data-testid="user-menu-trigger">
                  <div className="w-7 h-7 bg-gray-900 text-white rounded-full flex items-center justify-center text-xs font-bold">
                    {user?.name?.[0]?.toUpperCase() || "?"}
                  </div>
                  <div className="hidden md:block text-left">
                    <div className="text-xs font-semibold text-gray-900 leading-tight">{user?.name}</div>
                    <div className="text-[10px] uppercase tracking-wider text-gray-500 leading-tight">{user?.role}</div>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  <div className="text-sm font-semibold">{user?.name}</div>
                  <div className="text-xs text-gray-500 font-normal">{user?.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => logout().then(() => navigate("/login"))} data-testid="logout-button" className="text-red-600 gap-2 cursor-pointer">
                  <LogOut size={14} /> {t.signOut}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
