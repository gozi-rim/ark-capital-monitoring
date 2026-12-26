"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Lock, AlertCircle } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!configured) {
      setError(
        "Supabase credentials are not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to sign in."
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(signInError.message);
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const nextPath = params.get("next");
      const target =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/";

      router.push(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-canvas px-4">
      <div className="w-full max-w-md bg-surface-card border border-border-subtle rounded-lg p-8">
        <div className="flex items-center gap-2 text-brand-primary">
          <Lock className="h-4 w-4" strokeWidth={1.75} />
          <span className="text-xs font-semibold uppercase tracking-[0.12em]">
            Ark Capital
          </span>
        </div>

        <h1 className="mt-3 text-xl font-semibold text-ink-primary">
          Monitoring Officer Sign In
        </h1>
        <p className="mt-1.5 text-sm text-ink-secondary">
          Access portfolio liquidity positions, transaction registers, and ingestion audit logs.
        </p>

        {!configured && (
          <div className="mt-5 p-3.5 rounded-md border border-status-warning-border bg-status-warning-bg text-sm text-status-warning flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
            <p>
              Database connection variables are not configured in this environment yet.
              Authentication becomes active once Supabase credentials are added.
            </p>
          </div>
        )}

        {error && (
          <div className="mt-5 p-3.5 rounded-md border border-status-critical-border bg-status-critical-bg text-sm text-status-critical flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.75} />
            <p>{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium uppercase tracking-wider text-ink-secondary"
            >
              Work Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="officer@arkcapital.example"
              className="mt-1.5 w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium uppercase tracking-wider text-ink-secondary"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter password"
              className="mt-1.5 w-full px-3 py-2 text-sm rounded-md border border-border-subtle bg-surface-card text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-sm font-medium rounded-md bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
