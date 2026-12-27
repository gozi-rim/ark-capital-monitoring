"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { LoginShowcase } from "@/components/auth/LoginShowcase";
import { ArkLogo } from "@/components/brand/ArkLogo";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* Left Panel: White Form Surface */}
      <main className="flex flex-col min-h-screen bg-white">
        <div className="px-6 sm:px-10 pt-6 sm:pt-8">
          <Link
            href="/"
            className="inline-block text-xs font-medium text-slate-500 hover:text-[#0F2942] transition-colors"
          >
            Back to home
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-[380px] w-full mx-auto px-6 py-12 motion-hero">
            <Link href="/" className="inline-flex items-center">
              <ArkLogo size="md" />
            </Link>

            <h1 className="mt-8 text-2xl font-semibold tracking-tight text-[#0B1527]">
              Sign in
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary">
              Enter your credentials to open the monitoring workspace.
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

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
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
                  className="mt-1.5 h-11 w-full px-3.5 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0B1527] placeholder:text-ink-muted focus:outline-none focus:border-[#0F2942] focus:ring-2 focus:ring-[#0F2942]/12 transition-[border-color,box-shadow]"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-medium text-ink-secondary"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter password"
                    className="h-11 w-full pl-3.5 pr-11 text-sm rounded-lg border border-[#CBD5E1] bg-white text-[#0B1527] placeholder:text-ink-muted focus:outline-none focus:border-[#0F2942] focus:ring-2 focus:ring-[#0F2942]/12 transition-[border-color,box-shadow]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-md text-ink-muted hover:text-[#0F2942] transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.65} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.65} />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 px-4 text-sm font-medium rounded-lg bg-[#0F2942] text-white hover:bg-[#173B5E] active:scale-[0.99] disabled:opacity-60 transition-[background-color,transform] duration-150 cursor-pointer"
              >
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-ink-muted">
              Role-based access for Monitoring Officers and Company Analysts.
            </p>
          </div>
        </div>
      </main>

      {/* Right Panel: Full-Height Institutional Brand Showcase */}
      <LoginShowcase />
    </div>
  );
}
