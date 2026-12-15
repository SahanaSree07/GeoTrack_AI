"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function NotificationsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [prefs, setPrefs] = useState<any>(null);
  const [msg, setMsg] = useState("");

  const loadData = useCallback(async () => {
    const [nRes, pRes] = await Promise.all([
      apiFetch("/api/notifications"),
      apiFetch("/api/notifications/preferences"),
    ]);
    setItems(nRes.items || []);
    setPrefs(pRes);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const markRead = async (id: string) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: "POST" });
    await loadData();
  };

  const markAllRead = async () => {
    await apiFetch("/api/notifications/read-all", { method: "POST" });
    await loadData();
  };

  const togglePref = async (key: string, value: boolean) => {
    if (key === "browser_push_enabled" && value && typeof Notification !== "undefined") {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setMsg("Browser notification permission was not granted.");
        return;
      }
    }
    const updated = await apiFetch("/api/notifications/preferences", {
      method: "PUT",
      body: JSON.stringify({ [key]: value }),
    });
    setPrefs(updated);
    setMsg("Notification preferences updated.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notifications & Alerts</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Journey milestones, sharing permissions, delays, and alert preferences
          </p>
        </div>
        <button
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900"
        >
          <CheckCheck className="h-4 w-4 text-azure-500" /> Mark All Read
        </button>
      </div>

      {msg && (
        <div className="rounded-xl bg-azure-500/10 p-3 text-xs text-azure-500">{msg}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-900">
              No notifications yet.
            </div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-4 rounded-2xl border p-4 text-xs ${
                  n.is_read
                    ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-navy-900"
                    : "border-azure-500/40 bg-azure-500/5 dark:bg-azure-500/10"
                }`}
              >
                <div className="flex gap-3">
                  <Bell className={`mt-0.5 h-4 w-4 shrink-0 ${n.is_read ? "text-slate-400" : "text-azure-500"}`} />
                  <div>
                    <div className="font-bold">{n.title}</div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">{n.message}</p>
                    <div className="mt-1 text-[10px] text-slate-500">
                      {new Date(n.created_at).toLocaleString()} · {n.category}
                    </div>
                  </div>
                </div>
                {!n.is_read && (
                  <button
                    onClick={() => markRead(n.id)}
                    className="shrink-0 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <h2 className="mb-4 text-sm font-bold">Notification Preferences</h2>
          {prefs && (
            <div className="space-y-3 text-xs">
              {[
                { key: "journey_events", label: "Journey started & completed alerts" },
                { key: "sharing_events", label: "Location & journey sharing changes" },
                { key: "travel_delays", label: "Travel delay & anomaly alerts" },
                { key: "agent_updates", label: "AI Agent coordination updates" },
                { key: "browser_push_enabled", label: "Browser push notifications (asks permission)" },
              ].map((row) => (
                <label key={row.key} className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <span>{row.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[row.key])}
                    onChange={(e) => togglePref(row.key, e.target.checked)}
                    className="h-4 w-4"
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
