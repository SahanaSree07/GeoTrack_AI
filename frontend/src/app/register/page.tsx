"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Compass, Eye, EyeOff, Loader2, UserPlus, XCircle } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth, User } from "@/components/AuthProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { loginWithTokens } = useAuth();

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const emailValid = useMemo(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()), [email]);
  const passwordChecks = useMemo(
    () => ({
      length: password.length >= 8,
      upper: /[A-Z]/.test(password),
      lower: /[a-z]/.test(password),
      digit: /\d/.test(password),
    }),
    [password]
  );
  const passwordValid = passwordChecks.length && passwordChecks.upper && passwordChecks.lower && passwordChecks.digit;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!emailValid) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!passwordValid) {
      setError("Password must be at least 8 characters and include uppercase, lowercase, and a number.");
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; refresh_token: string; user: User }>(
        "/api/auth/register",
        {
          method: "POST",
          auth: false,
          body: JSON.stringify({
            full_name: fullName.trim(),
            username: username.trim(),
            email: email.trim(),
            password,
          }),
        }
      );
      loginWithTokens(res.access_token, res.refresh_token, res.user);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err?.message || "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-navy-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl dark:border-slate-800 dark:bg-navy-900">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-azure-500 to-indigo-600 text-white">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Create your account</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Private spatial intelligence & journey analytics
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-500">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Aarav Sharma"
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3.5 py-2.5 text-sm focus:border-azure-500 focus:outline-none dark:border-slate-700"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Username</label>
            <input
              type="text"
              required
              minLength={3}
              pattern="^[a-zA-Z0-9_.-]+$"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="aarav_s"
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3.5 py-2.5 text-sm focus:border-azure-500 focus:outline-none dark:border-slate-700"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3.5 py-2.5 text-sm focus:border-azure-500 focus:outline-none dark:border-slate-700"
            />
            {email.length > 0 && !emailValid && (
              <p className="mt-1 text-[11px] text-rose-500">Enter a valid email format (e.g. name@domain.com).</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 bg-transparent py-2.5 pl-3.5 pr-10 text-sm focus:border-azure-500 focus:outline-none dark:border-slate-700"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
              {[
                { ok: passwordChecks.length, label: "8+ characters" },
                { ok: passwordChecks.upper, label: "Uppercase (A-Z)" },
                { ok: passwordChecks.lower, label: "Lowercase (a-z)" },
                { ok: passwordChecks.digit, label: "Number (0-9)" },
              ].map((c) => (
                <div
                  key={c.label}
                  className={`flex items-center gap-1 ${
                    c.ok ? "text-emerald-500" : "text-slate-400"
                  }`}
                >
                  {c.ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                  <span>{c.label}</span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-azure-500 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Create Account
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-azure-500 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
