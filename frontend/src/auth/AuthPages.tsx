import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, LoaderCircle, LogOut, ShieldCheck } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "./AuthContext";
import "./auth.css";

function AuthShell({ eyebrow, title, subtitle, children }: { eyebrow: string; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="auth-page">
      <div className="auth-grid" aria-hidden="true" />
      <section className="auth-panel" aria-labelledby="auth-title">
        <Link className="auth-brand" to="/welcome" aria-label="ChaosBrain welcome">
          <img src="/CBA.png" alt="" /><span>CHAOSBRAIN</span>
        </Link>
        <header className="auth-heading">
          <span className="auth-eyebrow">{eyebrow}</span>
          <h1 id="auth-title">{title}</h1>
          <p>{subtitle}</p>
        </header>
        {children}
      </section>
    </main>
  );
}

async function startGoogle() {
  const response = await api.get<{ authorization_url: string }>("/api/auth/google");
  window.location.assign(response.data.authorization_url);
}

function GoogleButton({ label = "Continue with Google" }: { label?: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    api.get<{ configured: boolean }>("/api/auth/google/status")
      .then((response) => { if (active) setConfigured(response.data.configured); })
      .catch(() => { if (active) setConfigured(false); });
    return () => { active = false; };
  }, []);
  return (
    <div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {configured === false && (
        <div className="auth-guidance" style={{ marginBottom: 8 }}>
          Google sign-in is not configured yet. Add the Google OAuth credentials to the backend environment.
        </div>
      )}
      <button className="auth-google" type="button" disabled={loading || configured === false} onClick={async () => {
        setLoading(true); setError("");
        try { await startGoogle(); } catch (e: unknown) {
          setLoading(false);
          setError(typeof e === "object" && e !== null && "response" in e
            ? String((e as { response?: { data?: { detail?: string } } }).response?.data?.detail || "Google sign-in is unavailable")
            : "Google sign-in was cancelled or unavailable");
        }
      }}>
        {loading ? <LoaderCircle className="auth-spin" size={17} /> : <span className="google-mark">G</span>}
        {loading ? "Opening Google…" : configured === false ? "Google sign-in setup required" : label}
      </button>
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(params.get("error") || "");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setLoading(true); setError("");
    try {
      await api.post("/api/auth/login", { email, password });
      await refresh();
      navigate(params.get("next") || "/dashboard", { replace: true });
    } catch (e: unknown) {
      const detail = typeof e === "object" && e !== null && "response" in e
        ? (e as { response?: { data?: { detail?: string } } }).response?.data?.detail
        : undefined;
      setError(detail || "Sign-in failed");
    } finally { setLoading(false); }
  };
  return (
    <AuthShell eyebrow="SECURE ACCESS" title="Welcome back." subtitle="Access your infrastructure resilience workspace.">
      <GoogleButton />
      <div className="auth-divider"><span>or continue with email</span></div>
      <form className="auth-form" onSubmit={submit}>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <label>Email address<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<div className="auth-password"><input type={visible ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /><button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
        <Link className="auth-link auth-forgot" to="/forgot-password">Forgot password?</Link>
        <button className="auth-submit" type="submit" disabled={loading}>{loading ? <><LoaderCircle className="auth-spin" size={17} /> Signing in…</> : "Sign in"}</button>
      </form>
      <p className="auth-switch">Don't have an account? <Link to={`/register${params.get("next") ? `?next=${encodeURIComponent(params.get("next")!)}` : ""}`}>Create one.</Link></p>
      <Link className="auth-guest" to={params.get("next") || "/dashboard"}>Continue as Guest</Link>
    </AuthShell>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    if (password !== confirm) { setError("Passwords do not match"); return; }
    setLoading(true);
    try {
      await api.post("/api/auth/register", { full_name: fullName, email, password });
      navigate("/verify-email?registered=1");
    } catch (e: unknown) {
      setError(typeof e === "object" && e !== null && "response" in e
        ? String((e as { response?: { data?: { detail?: string } } }).response?.data?.detail || "Registration failed")
        : "Registration failed");
    } finally { setLoading(false); }
  };
  return (
    <AuthShell eyebrow="NEW WORKSPACE" title="Create your account." subtitle="Build a persistent resilience workspace.">
      <GoogleButton label="Continue with Google" />
      <div className="auth-divider"><span>or register with email</span></div>
      <form className="auth-form" onSubmit={submit}>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <label>Full name<input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" required /></label>
        <label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
        <label>Password<div className="auth-password"><input type={visible ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required /><button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
        <label>Confirm password<input type={visible ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required /></label>
        <div className="auth-guidance">Use 10+ characters with uppercase, lowercase, and a number.</div>
        <button className="auth-submit" type="submit" disabled={loading}>{loading ? <><LoaderCircle className="auth-spin" size={17} /> Creating account…</> : "Create account"}</button>
      </form>
      <p className="auth-switch">Already have an account? <Link to={`/login${params.get("next") ? `?next=${encodeURIComponent(params.get("next")!)}` : ""}`}>Sign in.</Link></p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const submit = async (event: FormEvent) => { event.preventDefault(); await api.post("/api/auth/forgot-password", { email }); setSent(true); };
  return <AuthShell eyebrow="ACCOUNT RECOVERY" title="Reset your password." subtitle="We'll send recovery instructions if the account exists."><form className="auth-form" onSubmit={submit}>{sent ? <div className="auth-success"><ShieldCheck size={18} /> If an account exists, recovery instructions have been sent.</div> : <><label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label><button className="auth-submit" type="submit">Send reset link</button></>}<Link className="auth-link" to="/login">Back to sign in</Link></form></AuthShell>;
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => { event.preventDefault(); if (password !== confirm) { setError("Passwords do not match"); return; } try { await api.post("/api/auth/reset-password", { token: params.get("token") || "", password }); navigate("/login?reset=1"); } catch (e: unknown) { setError(typeof e === "object" && e !== null && "response" in e ? String((e as { response?: { data?: { detail?: string } } }).response?.data?.detail || "Reset failed") : "Reset failed"); } };
  return <AuthShell eyebrow="ACCOUNT RECOVERY" title="Choose a new password." subtitle="The reset link is single-use and expires after one hour."><form className="auth-form" onSubmit={submit}>{error && <div className="auth-error" role="alert">{error}</div>}<label>New password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label><label>Confirm password<input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></label><button className="auth-submit" type="submit">Update password</button></form></AuthShell>;
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [state, setState] = useState<"idle" | "success" | "error">("idle");
  useEffect(() => {
    const token = params.get("token");
    if (!token) return;
    api.post("/api/auth/verify-email", { token }).then(() => setState("success")).catch(() => setState("error"));
  }, [params]);
  return <AuthShell eyebrow="EMAIL VERIFICATION" title={state === "success" ? "Email verified." : "Verify your email."} subtitle={state === "success" ? "Your account is ready to use." : "Check your inbox and open the verification link."}>{state === "error" && <div className="auth-error">The verification link is invalid or has expired.</div>}<Link className="auth-submit auth-link-button" to="/login">Continue to sign in</Link></AuthShell>;
}

export function AccountPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [saving, setSaving] = useState(false);
  useEffect(() => setFullName(user?.full_name || ""), [user]);
  if (!user) return null;
  const save = async (event: FormEvent) => { event.preventDefault(); setSaving(true); try { await api.patch("/api/auth/me", { full_name: fullName }); } finally { setSaving(false); } };
  return <main className="account-page"><section className="account-shell"><header className="account-heading"><div className="account-avatar">{user.full_name.slice(0, 1).toUpperCase()}</div><div><span className="auth-eyebrow">ACCOUNT PROFILE</span><h1>{user.full_name}</h1></div></header><div className="account-grid"><div className="account-card"><h2>Identity</h2><dl><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>Verification</dt><dd>{user.email_verified ? "Verified" : "Unverified"}</dd></div><div><dt>Provider</dt><dd>{user.oauth_providers.join(", ") || "Email / password"}</dd></div><div><dt>Created</dt><dd>{new Date(user.created_at).toLocaleDateString()}</dd></div></dl></div><form className="account-card" onSubmit={save}><h2>Profile</h2><label>Full name<input value={fullName} onChange={(e) => setFullName(e.target.value)} /></label><button className="auth-submit" type="submit" disabled={saving}>{saving ? "Saving…" : "Save profile"}</button></form></div><button className="account-logout" type="button" onClick={async () => { await logout(); navigate("/welcome", { replace: true }); }}><LogOut size={16} /> Sign out</button></section></main>;
}
