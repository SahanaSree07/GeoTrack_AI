"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Eye, Filter, Lock, Share2, ShieldCheck, Trash2 } from "lucide-react";
import SpatialMap from "@/components/SpatialMap";
import { apiFetch } from "@/lib/api";

function JourneySharingContent() {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<"live" | "history" | "incoming">("live");

  // Live share state
  const [liveRecipient, setLiveRecipient] = useState("");
  const [liveLabel, setLiveLabel] = useState("Live Commute Share");
  const [liveExpiryMin, setLiveExpiryMin] = useState(120);
  const [liveRequireAuth, setLiveRequireAuth] = useState(false);

  // History filter share state
  const [histRecipient, setHistRecipient] = useState("family@geotrack.ai");
  const [filterType, setFilterType] = useState<"today" | "week" | "month" | "selected">("today");
  const [histExpiryHours, setHistExpiryHours] = useState(72);
  const [allJourneys, setAllJourneys] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewResult, setPreviewResult] = useState<any>(null);

  const [outgoing, setOutgoing] = useState<any[]>([]);
  const [incoming, setIncoming] = useState<any[]>([]);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [copiedToken, setCopiedToken] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [outRes, inRes, jRes] = await Promise.all([
        apiFetch("/api/sharing/outgoing"),
        apiFetch("/api/sharing/incoming"),
        apiFetch("/api/journeys"),
      ]);
      setOutgoing(outRes);
      setIncoming(inRes);
      setAllJourneys(jRes);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const jid = searchParams.get("journeyId");
    if (jid) {
      setTab("history");
      setFilterType("selected");
      setSelectedIds([jid]);
    }
  }, [searchParams]);

  const handleCreateLiveShare = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const res = await apiFetch("/api/sharing/live", {
        method: "POST",
        body: JSON.stringify({
          recipient_email: liveRecipient.trim() || null,
          label: liveLabel,
          expires_in_minutes: Number(liveExpiryMin),
          create_share_link: true,
          require_auth: liveRequireAuth,
        }),
      });
      setFeedback(`Live share created! Share token: ${res.share_token}`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to create live share.");
    }
  };

  const handlePreviewHistory = async () => {
    setError("");
    setFeedback("");
    try {
      const res = await apiFetch("/api/sharing/history/preview", {
        method: "POST",
        body: JSON.stringify({
          recipient_email: histRecipient,
          filter_type: filterType,
          selected_journey_ids: selectedIds,
          expires_in_hours: Number(histExpiryHours),
          confirmed: false,
        }),
      });
      setPreviewResult(res);
    } catch (err: any) {
      setError(err?.message || "Preview failed.");
    }
  };

  const handleConfirmHistoryShare = async () => {
    setError("");
    setFeedback("");
    try {
      const res = await apiFetch("/api/sharing/history", {
        method: "POST",
        body: JSON.stringify({
          recipient_email: histRecipient,
          filter_type: filterType,
          selected_journey_ids: selectedIds,
          expires_in_hours: Number(histExpiryHours),
          confirmed: true,
        }),
      });
      setFeedback(`Confirmed! Shared ${res.shared_journey_count} journey(s) with ${res.recipient_email}.`);
      setPreviewResult(null);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Failed to share journey history.");
    }
  };

  const handleRevoke = async (permId: string) => {
    await apiFetch(`/api/sharing/${permId}/revoke`, { method: "POST" });
    setFeedback("Sharing permission revoked immediately.");
    await loadAll();
  };

  const copyShareUrl = (token: string) => {
    const url = `${window.location.origin}/share/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(""), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Journey & Live Location Sharing</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Explicit consent, time-limited tokens, Journey History Sharing Filter, and instant revocation
          </p>
        </div>
        <div className="flex gap-2">
          {[
            { id: "live", label: "Live Location Share" },
            { id: "history", label: "History Sharing Filter" },
            { id: "incoming", label: `Shared With Me (${incoming.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? "bg-azure-500 text-white"
                  : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-500">{error}</div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-500">
          {feedback}
        </div>
      )}

      {tab === "live" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleCreateLiveShare}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-navy-900"
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <Share2 className="h-4 w-4 text-azure-500" /> Share Live Location
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Registered Recipient Email (optional for link-only)</label>
                <input
                  type="email"
                  value={liveRecipient}
                  onChange={(e) => setLiveRecipient(e.target.value)}
                  placeholder="family@geotrack.ai"
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Session Label</label>
                <input
                  type="text"
                  value={liveLabel}
                  onChange={(e) => setLiveLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Expiration (minutes)</label>
                <input
                  type="number"
                  min={5}
                  max={10080}
                  value={liveExpiryMin}
                  onChange={(e) => setLiveExpiryMin(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={liveRequireAuth}
                  onChange={(e) => setLiveRequireAuth(e.target.checked)}
                />
                <span>Require viewer login to open share link</span>
              </label>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-azure-500 py-2.5 text-xs font-semibold text-white hover:bg-blue-600"
            >
              Activate Live Location Share
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-navy-900">
            <h2 className="mb-4 text-sm font-bold">Active & Past Sharing Permissions</h2>
            <div className="space-y-3">
              {outgoing.length === 0 && (
                <div className="text-xs text-slate-500">No sharing sessions created yet.</div>
              )}
              {outgoing.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold capitalize">{p.scope.replace("_", " ")}</span>
                      {p.history_filter_type && (
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-navy-800">
                          {p.history_filter_type} ({p.shared_journey_count})
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        p.is_active
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-slate-200 text-slate-600 dark:bg-navy-800 dark:text-slate-400"
                      }`}
                    >
                      {p.is_active ? "Active" : "Revoked / Expired"}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Recipient: {p.recipient_email || "Token Link"} · Expires:{" "}
                    {p.expires_at ? new Date(p.expires_at).toLocaleString() : "Never"}
                  </div>
                  {p.is_active && (
                    <div className="mt-2 flex items-center gap-2">
                      {p.share_token && (
                        <button
                          onClick={() => copyShareUrl(p.share_token)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-navy-800"
                        >
                          {copiedToken === p.share_token ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                          Copy Share Link
                        </button>
                      )}
                      <button
                        onClick={() => handleRevoke(p.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/25"
                      >
                        <Trash2 className="h-3 w-3" /> Revoke Immediately
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "history" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-navy-900">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Filter className="h-4 w-4 text-azure-500" /> Journey History Sharing Filter
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Recipient Email (Registered GeoTrack User)</label>
                <input
                  type="email"
                  required
                  value={histRecipient}
                  onChange={(e) => setHistRecipient(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Sharing Period Filter</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "today", label: "Today's journeys" },
                    { id: "week", label: "This week's journeys" },
                    { id: "month", label: "This month's journeys" },
                    { id: "selected", label: "Individually selected" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFilterType(opt.id as any);
                        setPreviewResult(null);
                      }}
                      className={`rounded-xl border px-3 py-2 text-left font-medium ${
                        filterType === opt.id
                          ? "border-azure-500 bg-azure-500/10 text-azure-500"
                          : "border-slate-300 dark:border-slate-700"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {filterType === "selected" && (
                <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  {allJourneys.map((j) => (
                    <label key={j.id} className="flex cursor-pointer items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(j.id)}
                          onChange={(e) => {
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, j.id] : prev.filter((id) => id !== j.id)
                            );
                          }}
                        />
                        <span className="font-medium">{j.title}</span>
                      </span>
                      <span className="text-[11px] text-slate-500">{j.distance_km.toFixed(1)} km</span>
                    </label>
                  ))}
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold">Expiration (hours)</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={histExpiryHours}
                  onChange={(e) => setHistExpiryHours(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
                />
              </div>

              <button
                type="button"
                onClick={handlePreviewHistory}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-azure-500 py-2.5 font-semibold text-azure-500 hover:bg-azure-500/10"
              >
                <Eye className="h-4 w-4" /> Preview Matching Journeys
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-navy-900">
            <h2 className="mb-3 text-sm font-bold">Share Preview & Confirmation</h2>
            {!previewResult ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
                Click <strong>Preview Matching Journeys</strong> to verify the exact records before granting recipient access.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-xs dark:bg-navy-950">
                  <span>
                    Filter: <strong className="capitalize">{previewResult.filter_type}</strong>
                  </span>
                  <span>
                    Recipient: <strong>{histRecipient}</strong>
                  </span>
                  <span>
                    Matches: <strong>{previewResult.count}</strong>
                  </span>
                </div>
                <div className="max-h-60 space-y-2 overflow-y-auto">
                  {previewResult.journeys.map((j: any) => (
                    <div key={j.id} className="flex justify-between rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-800">
                      <div>
                        <div className="font-semibold">{j.title}</div>
                        <div className="text-[11px] text-slate-500">{new Date(j.started_at).toLocaleString()}</div>
                      </div>
                      <div className="font-bold">{j.distance_km} km</div>
                    </div>
                  ))}
                </div>
                {previewResult.count > 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmHistoryShare}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <ShieldCheck className="h-4 w-4" /> Confirm & Share {previewResult.count} Journey(s)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "incoming" && (
        <div className="space-y-4">
          {incoming.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-900">
              <Lock className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              No active locations or journeys have been shared with your account.
            </div>
          ) : (
            incoming.map((item) => (
              <div
                key={item.permission_id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900"
              >
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold">{item.owner_name}</span> ({item.owner_email}) shared{" "}
                    <span className="font-semibold capitalize">{item.scope.replace("_", " ")}</span>
                  </div>
                  <span className="text-slate-500">
                    Expires {item.expires_at ? new Date(item.expires_at).toLocaleString() : "N/A"}
                  </span>
                </div>

                {item.live_location && item.live_location.latitude && (
                  <SpatialMap
                    currentPosition={[item.live_location.latitude, item.live_location.longitude]}
                    heightClass="h-[260px]"
                  />
                )}

                {item.shared_journeys?.length > 0 && (
                  <div className="space-y-2">
                    {item.shared_journeys.map((sj: any) => (
                      <div key={sj.id} className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                        <div className="flex justify-between font-semibold">
                          <span>{sj.title}</span>
                          <span>
                            {sj.distance_km} km · {Math.round(sj.duration_seconds / 60)} min
                          </span>
                        </div>
                        {sj.points?.length >= 2 && (
                          <div className="mt-2">
                            <SpatialMap
                              recordedPath={sj.points.map((pt: any) => [pt.latitude, pt.longitude])}
                              heightClass="h-[200px]"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function JourneySharingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading sharing controls...</div>}>
      <JourneySharingContent />
    </Suspense>
  );
}
