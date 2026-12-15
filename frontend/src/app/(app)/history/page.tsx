"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Clock, MapPin, Search, Share2, Trash2, X } from "lucide-react";
import SpatialMap from "@/components/SpatialMap";
import { apiFetch } from "@/lib/api";

function JourneyHistoryContent() {
  const searchParams = useSearchParams();
  const [journeys, setJourneys] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("started_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedDetail, setSelectedDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadJourneys = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ sort_by: sortBy, sort_order: sortOrder });
      if (search.trim()) params.set("search", search.trim());
      if (dateFrom) params.set("date_from", new Date(dateFrom).toISOString());
      if (dateTo) params.set("date_to", new Date(dateTo + "T23:59:59").toISOString());
      const res = await apiFetch(`/api/journeys?${params.toString()}`);
      setJourneys(res);
    } finally {
      setLoading(false);
    }
  }, [search, sortBy, sortOrder, dateFrom, dateTo]);

  useEffect(() => {
    loadJourneys();
  }, [loadJourneys]);

  const openDetail = async (id: string) => {
    const detail = await apiFetch(`/api/journeys/${id}`);
    setSelectedDetail(detail);
  };

  useEffect(() => {
    const id = searchParams.get("id");
    if (id) openDetail(id);
  }, [searchParams]);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this journey permanently?")) return;
    await apiFetch(`/api/journeys/${id}`, { method: "DELETE" });
    if (selectedDetail?.id === id) setSelectedDetail(null);
    await loadJourneys();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Journey History</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Search, filter, inspect route maps, or share individual journeys
          </p>
        </div>
        <Link
          href="/sharing"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900"
        >
          <Share2 className="h-3.5 w-3.5 text-azure-500" /> Share History Filter
        </Link>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-navy-900">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, origin, destination..."
            className="w-full rounded-xl border border-slate-300 bg-transparent py-2 pl-9 pr-3 text-xs dark:border-slate-700"
          />
        </div>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-xs dark:border-slate-700"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-xs dark:border-slate-700"
        />
        <div className="flex gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-navy-950"
          >
            <option value="started_at">Date</option>
            <option value="distance_km">Distance</option>
            <option value="duration_seconds">Duration</option>
            <option value="avg_speed_kmh">Avg Speed</option>
          </select>
          <button
            onClick={() => setSortOrder((o) => (o === "desc" ? "asc" : "desc"))}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700"
          >
            {sortOrder === "desc" ? "↓" : "↑"}
          </button>
        </div>
      </div>

      {/* Table / Cards */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-navy-900">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading journey history...</div>
        ) : journeys.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No journeys matched your filters. Start tracking to record your first route!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-navy-950">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date & Title</th>
                  <th className="px-4 py-3 font-semibold">Origin → Destination</th>
                  <th className="px-4 py-3 font-semibold">Distance</th>
                  <th className="px-4 py-3 font-semibold">Duration</th>
                  <th className="px-4 py-3 font-semibold">Avg Speed</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {journeys.map((j) => (
                  <tr
                    key={j.id}
                    onClick={() => openDetail(j.id)}
                    className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-navy-800/60"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold">{j.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(j.started_at).toLocaleString()}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-azure-500" />
                        <span>{j.origin_name || "Origin"}</span>
                        <span>→</span>
                        <span>{j.destination_name || "Destination"}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold">{j.distance_km.toFixed(2)} km</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {Math.round(j.duration_seconds / 60)} min
                      </span>
                    </td>
                    <td className="px-4 py-3">{j.avg_speed_kmh.toFixed(1)} km/h</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-azure-500/15 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-azure-500">
                        {j.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/sharing?journeyId=${j.id}`}
                          className="rounded-lg p-1.5 text-azure-500 hover:bg-azure-500/10"
                          title="Share this journey"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          onClick={() => handleDelete(j.id)}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                          title="Delete journey"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-navy-900">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">{selectedDetail.title}</h2>
                <p className="text-xs text-slate-500">
                  {selectedDetail.origin_name || "Origin"} → {selectedDetail.destination_name || "Destination"} ·{" "}
                  {selectedDetail.transport_mode}
                </p>
              </div>
              <button
                onClick={() => setSelectedDetail(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-navy-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
                <div className="text-slate-500">Distance</div>
                <div className="mt-1 font-bold">{selectedDetail.distance_km.toFixed(2)} km</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
                <div className="text-slate-500">Duration</div>
                <div className="mt-1 font-bold">{Math.round(selectedDetail.duration_seconds / 60)} min</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
                <div className="text-slate-500">Avg Speed</div>
                <div className="mt-1 font-bold">{selectedDetail.avg_speed_kmh.toFixed(1)} km/h</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
                <div className="text-slate-500">Max Speed</div>
                <div className="mt-1 font-bold">{selectedDetail.max_speed_kmh.toFixed(1)} km/h</div>
              </div>
            </div>

            <SpatialMap
              recordedPath={(selectedDetail.points || []).map((p: any) => [p.latitude, p.longitude])}
              currentPosition={
                selectedDetail.origin_lat ? [selectedDetail.origin_lat, selectedDetail.origin_lng] : null
              }
              destination={
                selectedDetail.destination_lat
                  ? {
                      lat: selectedDetail.destination_lat,
                      lng: selectedDetail.destination_lng,
                      name: selectedDetail.destination_name || "Destination",
                    }
                  : null
              }
              heightClass="h-[340px]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function JourneyHistoryPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading journey history...</div>}>
      <JourneyHistoryContent />
    </Suspense>
  );
}
