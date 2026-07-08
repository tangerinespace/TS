import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Landmark } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { errMsg } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "applicant", organization: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register(form);
      navigate("/dashboard");
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md bg-white border border-gray-200 rounded-md shadow-sm p-8">
        <div className="flex items-center gap-2.5 mb-8">
          <div className="w-9 h-9 bg-gray-900 rounded-md flex items-center justify-center">
            <Landmark size={18} className="text-white" />
          </div>
          <span className="font-heading font-black text-2xl tracking-tight text-gray-900">PermitIQ</span>
        </div>
        <h1 className="font-heading text-2xl font-black tracking-tight text-gray-900 mb-6">Create account</h1>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label className="label-caps">Full name</Label>
            <Input data-testid="register-name-input" required value={form.name} onChange={(e) => set("name", e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <Label className="label-caps">Email</Label>
            <Input data-testid="register-email-input" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <Label className="label-caps">Password</Label>
            <Input data-testid="register-password-input" type="password" required value={form.password} onChange={(e) => set("password", e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <Label className="label-caps">Role</Label>
            <Select value={form.role} onValueChange={(v) => set("role", v)}>
              <SelectTrigger data-testid="register-role-select" className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="applicant">Applicant / Designer</SelectItem>
                <SelectItem value="reviewer">Municipal Reviewer</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="label-caps">Organization</Label>
            <Input data-testid="register-org-input" value={form.organization} onChange={(e) => set("organization", e.target.value)} className="mt-1.5" placeholder="Firm or municipality" />
          </div>
          {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2" data-testid="register-error-message">{error}</div>}
          <Button type="submit" data-testid="register-submit-button" disabled={loading} className="w-full bg-gray-900 hover:bg-gray-800 text-white font-semibold">
            {loading ? "Creating…" : "Create account"}
          </Button>
        </form>
        <p className="mt-6 text-sm text-gray-600">
          Already registered?{" "}
          <Link to="/login" data-testid="login-link" className="font-semibold text-gray-900 underline underline-offset-2">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
