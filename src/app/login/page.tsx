"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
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
          : "/dashboard";

      router.push(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-sidebar px-4 py-12">
      <div className="w-full max-w-[400px]">
        <div className="bg-white border border-border-subtle rounded-2xl p-8 shadow-[0_1px_3px_rgba(11,21,39,0.04)]">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-brand-primary shrink-0">
              <svg
                width="15"
                height="15"
                viewBox="0 0 14 14"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M2.5 11L6.25 3H7.75L11.5 11"
                  stroke="white"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M4.2 8.2H9.8"
                  stroke="white"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink-primary">
              Ark Capital
            </span>
          </Link>

          <h1 className="mt-6 text-[22px] font-semibold tracking-[-0.025em] text-ink-primary">
            Sign in
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Portfolio monitoring and risk workspace.
          </p>

          {!configured && (
            <div className="mt-5 p-3.5 rounded-lg bg-status-warning-bg text-sm text-status-warning flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.65} />
              <p>Database credentials are not configured in this environment.</p>
            </div>
          )}

          {error && (
            <div className="mt-5 p-3.5 rounded-lg bg-status-critical-bg text-sm text-status-critical flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" strokeWidth={1.65} />
              <p>{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-ink-secondary"
              >
                Work email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="officer@arkcapital.example"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm rounded-lg border border-border-strong/80 bg-white text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10 transition-shadow"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-ink-secondary"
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
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm rounded-lg border border-border-strong/80 bg-white text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10 transition-shadow"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-brand-primary text-white hover:bg-brand-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </div>

        <p className="mt-5 text-center text-xs text-ink-muted">
          <Link href="/" className="hover:text-ink-primary transition-colors">
            Back to home
          </Link>
        </p>
      </div>
    </div>
  );
}
