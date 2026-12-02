"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ApiError, auth, cases } from "@/lib/api";
import type { SessionUser } from "@/lib/types";

interface AuthValue {
  user: SessionUser;
  level: string;
  label: string;
  canManage: boolean;
  canAdmin: boolean;
  canSuper: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth outside provider");
  return value;
}

interface Session {
  user: SessionUser;
  level: string;
  label: string;
}

async function loadSession(): Promise<Session> {
  const me = await auth.me();
  const access = await cases.access();
  return { user: { ...me, permissions: access.permissions }, level: access.level ?? "", label: access.label };
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [checked, setChecked] = useState(false);
  const [denied, setDenied] = useState<string | null>(null);

  useEffect(() => {
    loadSession()
      .then(setSession)
      .catch((error: unknown) => {
        // Signed in but without a complaints level: say so instead of showing the login again.
        if (error instanceof ApiError && error.status === 403) {
          auth.me().then((me) => setDenied(me.email)).catch(() => undefined);
        }
        setSession(null);
      })
      .finally(() => setChecked(true));
  }, []);

  const signOut = useCallback(async () => {
    await auth.logout().catch(() => undefined);
    setSession(null);
    setDenied(null);
  }, []);

  if (!checked) return <div className="center-note"><span className="spinner" /></div>;

  if (denied) {
    return (
      <div className="login-page">
        <div className="login-card">
          <h1>No access</h1>
          <p className="muted" style={{ textAlign: "center" }}>
            {denied} is not allowed to use the Worker Complaint Portal. Ask an administrator for access.
          </p>
          <button className="btn" onClick={signOut}>
            Sign out
          </button>
        </div>
      </div>
    );
  }
  if (!session) return <Login onSignedIn={(next) => setSession(next)} />;

  const permissions = new Set(session.user.permissions);
  return (
    <AuthContext.Provider
      value={{
        user: session.user,
        level: session.level,
        label: session.label,
        canManage: permissions.has("complaints.manage"),
        canAdmin: permissions.has("complaints.admin"),
        canSuper: permissions.has("complaints.super"),
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function Login({ onSignedIn }: { onSignedIn: (session: Session) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await auth.login(email.trim(), password);
      onSignedIn(await loadSession());
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.status === 403
            ? "This account is not allowed to use the Worker Complaint Portal."
            : err.message
          : "Could not sign in",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="logo-chip">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/novarise-white.png" alt="NOVARISE" />
        </div>
        <p className="eyebrow" style={{ textAlign: "center", margin: 0 }}>
          Complaint Management
        </p>
        <h1>Staff sign in</h1>
        {error && <div className="alert error">{error}</div>}
        <label className="field">
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoFocus />
        </label>
        <label className="field">
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="current-password" />
        </label>
        <button className="btn primary lg" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <p className="muted sm" style={{ textAlign: "center" }}>
          Workers do not sign in. They use the form at novarisesa.com/complain.
        </p>
      </form>
    </div>
  );
}
