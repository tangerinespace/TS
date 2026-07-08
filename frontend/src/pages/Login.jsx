import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Landmark, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { errMsg } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";

// Public POC demo accounts (also documented in the project README/test docs).
// These are intentionally exposed quick-fill logins for the demo environment —
// they are NOT API keys or production secrets.
const DEMOS = [
  { role: "Reviewer", email: "reviewer@permitiq.ca", password: "Reviewer123!" },
  { role: "Applicant", email: "applicant@permitiq.ca", password: "Applicant123!" },
  { role: "Admin", email: "admin@permitiq.ca", password: "Admin123!" },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-white">
      <div className="w-full lg:w-[460px] flex flex-col justify-center px-10 lg:px-14">
        <div className="flex items-center gap-2.5 mb-10">
          <div className="w-9 h-9 bg-gray-900 rounded-md flex items-center justify-center">
            <Landmark size={18} className="text-white" />
          </div>
          <span className="font-heading font-black text-2xl tracking-tight text-gray-900">PermitIQ</span>
        </div>
        <h1 className="font-heading text-3xl font-black tracking-tight text-gray-900 mb-2">Sign in</h1>
        <p className="text-sm text-gray-600 mb-8">AI-assisted municipal permit compliance review — human decisions, machine precision.</p>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="email" className="label-caps">Email</Label>
            <Input id="email" data-testid="login-email-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5" placeholder="you@municipality.ca" />
          </div>
          <div>
            <Label htmlFor="password" className="label-caps">Password</Label>
            <Input id="password" data-testid="login-password-input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1.5" placeholder="••••••••" />
          </div>
          {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" data-testid="login-error-message">{error}</div>}
          <Button type="submit" data-testid="login-submit-button" disabled={loading} className="w-full bg-gray-900 hover:bg-gray-800 text-white font-semibold">
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <div className="mt-8">
          <div className="label-caps mb-3">Demo accounts</div>
          <div className="grid grid-cols-3 gap-2">
            {DEMOS.map((d) => (
              <button
                key={d.role}
                data-testid={`demo-login-${d.role.toLowerCase()}`}
                onClick={() => { setEmail(d.email); setPassword(d.password); }}
                className="border border-gray-300 rounded-md px-2 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {d.role}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-8 text-sm text-gray-600">
          No account?{" "}
          <Link to="/register" data-testid="register-link" className="font-semibold text-gray-900 underline underline-offset-2">Register</Link>
        </p>
      </div>
      <div className="hidden lg:block flex-1 relative bg-gray-900">
        <img
          src="https://images.pexels.com/photos/18145424/pexels-photo-18145424.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"
          alt="Municipal building"
          className="absolute inset-0 w-full h-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gray-900/50" />
        <div className="absolute bottom-0 left-0 right-0 p-12">
          <div className="flex items-center gap-2 text-white/90 mb-3">
            <ShieldCheck size={18} />
            <span className="label-caps text-white/70">Decision-support platform</span>
          </div>
          <p className="font-heading text-2xl font-bold text-white max-w-lg leading-snug">
            Deterministic rules. Traceable clauses. Every final permit decision stays with authorized municipal staff.
          </p>
        </div>
      </div>
    </div>
  );
}
