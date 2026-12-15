"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Compass, Eye, EyeOff, KeyRound, Loader2, LogIn } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth, User } from "@/components/AuthProvider";

export default function LoginPage() {
  const router = useRouter();
  const { loginWithTokens } = useAuth();

  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Password reset modal state
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [resetMsg, setResetMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; refresh_token: string; user: User }>(
        "/api/auth/login",
        {
          method: "POST",
          auth: false,
          body: JSON.stringify({ email_or_username: emailOrUsername, password }),
        }
      );
      loginWithTokens(res.access_token, res.refresh_token, res.user);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err?.message || "Invalid credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetMsg("");
    try {
      const res = await apiFetch<{ message: string; dev_reset_token?: string }>(
        "/api/auth/password-reset/request",
        {
          method: "POST",
          auth: false,
          body: JSON.stringify({ email: resetEmail }),
        }
      );
      if (res.dev_reset_token) {
        setResetToken(res.dev_reset_token);
        setResetMsg("Reset token generated (auto-filled in development mode). Enter your new password below.");
      } else {
        setResetMsg(res.message);
      }
      setResetStep("confirm");
    } catch (err: any) {
      setResetMsg(err?.message || "Reset request failed.");
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/auth/password-reset/confirm", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ token: resetToken, new_password: newPassword }),
      });
      setResetMsg("Password reset successful! You can now sign in.");
      setTimeout(() => {
        setShowReset(false);
        setResetStep("request");
      }, 1500);
    } catch (err: any) {
      setResetMsg(err?.message || "Failed to reset password.");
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
            <h1 className="text-xl font-bold">Welcome back</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in to GeoTrack AI Spatial Intelligence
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
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Email or Username
            </label>
            <input
              type="text"
              required
              value={emailOrUsername}
              onChange={(e) => setEmailOrUsername(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3.5 py-2.5 text-sm focus:border-azure-500 focus:outline-none dark:border-slate-700"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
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
          </div>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setEmailOrUsername("demo@geotrack.ai");
                setPassword("GeoTrackDemo123!");
              }}
              className="font-medium text-azure-500 hover:underline"
            >
              Fill Demo Account
            </button>
            <button
              type="button"
              onClick={() => setShowReset(true)}
              className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-azure-500 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            Sign In
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Don&apos;t have an account?{" "}
          <Link href="/register" className="font-semibold text-azure-500 hover:underline">
            Create an account
          </Link>
        </p>
      </div>

      {showReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-navy-900">
            <div className="mb-4 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-azure-500" />
              <h2 className="text-base font-bold">Reset Password</h2>
            </div>
            {resetMsg && (
              <div className="mb-3 rounded-xl bg-azure-500/10 p-3 text-xs text-azure-500">{resetMsg}</div>
            )}
            {resetStep === "request" ? (
              <form onSubmit={handleResetRequest} className="space-y-3">
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Enter your account email"
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReset(false)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs dark:border-slate-700"
                  >
                    Close
                  </button>
                  <button type="submit" className="rounded-xl bg-azure-500 px-4 py-2 text-xs font-semibold text-white">
                    Request Reset
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleResetConfirm} className="space-y-3">
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Reset token"
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
                />
                <div className="relative">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 8 chars)"
                    className="w-full rounded-xl border border-slate-300 bg-transparent py-2 pl-3 pr-10 text-sm dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReset(false)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs dark:border-slate-700"
                  >
                    Close
                  </button>
                  <button type="submit" className="rounded-xl bg-azure-500 px-4 py-2 text-xs font-semibold text-white">
                    Confirm Password
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
