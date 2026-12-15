"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Shield, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/api";

export default function PrivacySecurityPage() {
  const { user, refreshUser } = useAuth();
  const [allowAi, setAllowAi] = useState(true);
  const [allowExternal, setAllowExternal] = useState(false);
  const [retentionDays, setRetentionDays] = useState(90);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    if (user?.profile) {
      setAllowAi(user.profile.allow_ai_analysis);
      setAllowExternal(user.profile.allow_external_agents);
      setRetentionDays(user.profile.location_retention_days);
    }
  }, [user]);

  const loadLogs = useCallback(async () => {
    try {
      const logs = await apiFetch("/api/auth/audit-logs?limit=50");
      setAuditLogs(logs);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const savePrivacy = async () => {
    await apiFetch("/api/auth/profile", {
      method: "PUT",
      body: JSON.stringify({
        allow_ai_analysis: allowAi,
        allow_external_agents: allowExternal,
        location_retention_days: Number(retentionDays),
      }),
    });
    await refreshUser();
    await loadLogs();
    setStatusMsg("Privacy & data retention settings saved.");
  };

  const purgeOldData = async () => {
    if (!confirm(`Delete all journeys older than ${retentionDays} days?`)) return;
    const res = await apiFetch("/api/auth/retention/purge-old-journeys", { method: "POST" });
    setStatusMsg(`Purged ${res.deleted_journeys} journey(s) older than ${res.retention_days} days.`);
    await loadLogs();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Privacy & Security</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Private-by-default controls, external agent disclosure boundaries, retention purge, and audit logs
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-500">{statusMsg}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Shield className="h-4 w-4 text-emerald-500" /> Data Governance & Consent Controls
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div>
                <div className="font-semibold">Allow Internal AI Journey Analysis</div>
                <div className="text-[11px] text-slate-500">Enables the 6 internal GeoTrack agents on your private journeys.</div>
              </div>
              <input type="checkbox" checked={allowAi} onChange={(e) => setAllowAi(e.target.checked)} className="h-4 w-4" />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div>
                <div className="font-semibold">Allow External Open Agentic Web Peers</div>
                <div className="text-[11px] text-slate-500">Even when enabled, every peer call still prompts explicit consent.</div>
              </div>
              <input type="checkbox" checked={allowExternal} onChange={(e) => setAllowExternal(e.target.checked)} className="h-4 w-4" />
            </label>

            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <label className="mb-1 block font-semibold">Location Retention Window (days)</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={savePrivacy}
                className="flex-1 rounded-xl bg-azure-500 py-2.5 font-semibold text-white hover:bg-blue-600"
              >
                Save Privacy Settings
              </button>
              <button
                onClick={purgeOldData}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 px-4 py-2.5 font-semibold text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" /> Purge Expired
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-navy-900">
          <h2 className="mb-4 text-sm font-bold">Security Audit Log</h2>
          <div className="max-h-96 space-y-2 overflow-y-auto text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex justify-between font-semibold">
                  <span className="font-mono text-azure-500">{log.action}</span>
                  <span className="text-[11px] text-slate-500">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Resource: {log.resource_type} {log.resource_id ? `(${log.resource_id})` : ""}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
