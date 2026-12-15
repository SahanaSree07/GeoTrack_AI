"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Clock, MapPin, Navigation, Route as RouteIcon } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";

const COLORS = ["#2563eb", "#10b981", "#8b5cf6", "#f59e0b", "#ef4444"];

export default function TravelAnalyticsPage() {
  const [period, setPeriod] = useState("30d");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ period });
      if (period === "custom") {
        if (dateFrom) params.set("date_from", new Date(dateFrom).toISOString());
        if (dateTo) params.set("date_to", new Date(dateTo + "T23:59:59").toISOString());
      }
      const res = await apiFetch(`/api/analytics/overview?${params.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [period, dateFrom, dateTo]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const s = data?.summary || {};
  const c = data?.charts || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Travel Analytics</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All metrics calculated directly from your saved journey records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "today", label: "Today" },
            { id: "7d", label: "Last 7 days" },
            { id: "30d", label: "Last 30 days" },
            { id: "month", label: "This month" },
            { id: "custom", label: "Custom range" },
          ].map((opt) => (
            <button
              key={opt.id}
              onClick={() => setPeriod(opt.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                period === opt.id
                  ? "bg-azure-500 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-navy-900">
          <span>From:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-xl border border-slate-300 bg-transparent px-3 py-1.5 dark:border-slate-700"
          />
          <span>To:</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-xl border border-slate-300 bg-transparent px-3 py-1.5 dark:border-slate-700"
          />
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Distance</span>
            <RouteIcon className="h-4 w-4 text-azure-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{s.total_distance_km ?? 0} km</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Journeys</span>
            <Navigation className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{s.total_journeys ?? 0}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Average Duration</span>
            <Clock className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-bold">{s.avg_duration_min ?? 0} min</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Avg Daily Distance</span>
            <BarChart3 className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{s.avg_daily_distance_km ?? 0} km</div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-900">
          Calculating analytics...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
            <h3 className="mb-4 text-sm font-bold">Daily Distance (km)</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={c.daily_distance || []}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="distance_km" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
            <h3 className="mb-4 text-sm font-bold">Weekly Travel Activity</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={c.weekly_activity || []}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="distance_km" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
            <h3 className="mb-4 text-sm font-bold">Journey Duration Comparison (min)</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={c.duration_comparison || []}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="duration_min" stroke="#8b5cf6" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
            <h3 className="mb-4 text-sm font-bold">Monthly Distance & Transport Mix</h3>
            <div className="grid h-64 grid-cols-2 gap-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={c.monthly_distance || []}>
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="distance_km" fill="#f59e0b" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={c.transport_breakdown || []}
                    dataKey="count"
                    nameKey="mode"
                    cx="50%"
                    cy="50%"
                    outerRadius={65}
                    label
                  >
                    {(c.transport_breakdown || []).map((_: any, i: number) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
            <h3 className="mb-3 text-sm font-bold">Most Frequently Visited Destinations</h3>
            <div className="space-y-2 text-xs">
              {(c.frequent_destinations || []).length === 0 && (
                <div className="text-slate-500">No destination records yet.</div>
              )}
              {(c.frequent_destinations || []).map((d: any) => (
                <div key={d.name} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-navy-950">
                  <span className="flex items-center gap-2 font-medium">
                    <MapPin className="h-3.5 w-3.5 text-azure-500" /> {d.name}
                  </span>
                  <span className="font-bold">{d.visits} visit(s)</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
            <h3 className="mb-3 text-sm font-bold">Frequently Travelled Routes</h3>
            <div className="space-y-2 text-xs">
              {(c.frequent_routes || []).length === 0 && (
                <div className="text-slate-500">No repeated routes recorded yet.</div>
              )}
              {(c.frequent_routes || []).map((r: any) => (
                <div key={r.route} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-navy-950">
                  <span className="font-medium">{r.route}</span>
                  <span className="text-slate-500">
                    {r.trips} trip(s) · avg {r.avg_duration_min} min
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
