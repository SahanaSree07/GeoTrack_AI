"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Compass,
  Globe,
  Lock,
  Mic,
  Navigation,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";

const FEATURES = [
  {
    icon: Navigation,
    title: "Live Browser GPS Tracking",
    desc: "Real Geolocation API tracking with distance, speed, pause/resume controls, polyline paths, and WebSocket updates.",
  },
  {
    icon: Mic,
    title: "Voice Spatial Assistant",
    desc: "Speak naturally via Web Speech API to find places, search nearby POIs, query journeys, or ask for routes.",
  },
  {
    icon: Bot,
    title: "6 Specialised AI Agents",
    desc: "Location, Journey Analysis, Scikit-learn ETA Prediction, Route Recommendation, Travel Insights, and Sharing Permission agents.",
  },
  {
    icon: Share2,
    title: "Granular Sharing & Filters",
    desc: "Share live location or filter journey history by today, this week, this month, or hand-picked trips with instant revocation.",
  },
  {
    icon: BarChart3,
    title: "Real Travel Analytics",
    desc: "Interactive Recharts dashboards computed directly from your saved journeys with custom date range filters.",
  },
  {
    icon: Globe,
    title: "Open Agentic Web MVP 0.3",
    desc: "Publishes portable agent-manifest.json & network JSON, runs in-browser with BYOK, and connects to external peers behind consent.",
  },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-navy-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-navy-950/80">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-azure-500 to-indigo-600 text-white shadow-lg shadow-azure-500/25">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">GeoTrack AI</span>
              <span className="ml-2 hidden rounded-full bg-azure-500/15 px-2 py-0.5 text-[10px] font-semibold text-azure-500 sm:inline">
                Open Agentic Web
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-navy-800"
            >
              {theme === "dark" ? "Light Mode" : "Dark Mode"}
            </button>
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl bg-azure-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-azure-500/25 hover:bg-blue-600"
              >
                Open Dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-800"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-azure-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-azure-500/25 hover:bg-blue-600"
                >
                  Get Started <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden px-4 py-20 sm:px-6 lg:py-28">
          <div className="mx-auto max-w-5xl text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-azure-500/30 bg-azure-500/10 px-4 py-1.5 text-xs font-semibold text-azure-500 dark:text-blue-400">
              <Activity className="h-3.5 w-3.5" />
              Agentic Spatial Intelligence Network · Open Agentic Web Challenge
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl">
              Transform Location Tracking into{" "}
              <span className="bg-gradient-to-r from-blue-500 via-indigo-400 to-emerald-400 bg-clip-text text-transparent">
                Intelligent Journey Management
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base text-slate-600 dark:text-slate-300 sm:text-lg">
              GeoTrack AI combines real-time browser GPS tracking, voice-powered destination search, six collaborating AI agents, ML-driven ETA prediction, privacy-first location sharing, and decentralized Open Agentic Web interoperability.
            </p>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <Link
                href={user ? "/dashboard" : "/register"}
                className="inline-flex items-center gap-2 rounded-2xl bg-azure-500 px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-azure-500/30 transition hover:bg-blue-600"
              >
                Launch Spatial Workspace <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-100 dark:hover:bg-navy-800"
              >
                Sign In / Try Demo Account
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-navy-900"
                >
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-azure-500/15 text-azure-500 dark:text-blue-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold">{feat.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {feat.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="border-t border-slate-200 bg-white/60 py-14 dark:border-slate-800 dark:bg-navy-900/50">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-8 w-8 text-emerald-500" />
              <div>
                <h4 className="text-sm font-bold">Private-by-Default Architecture</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Explicit GPS permission, backend-enforced sharing controls, deny-by-default sly_data, and audit logs.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Lock className="h-4 w-4 text-azure-500" />
              <span>Public Manifest:</span>
              <a href="/agent-manifest.json" target="_blank" className="font-mono text-azure-500 underline">
                /agent-manifest.json
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
