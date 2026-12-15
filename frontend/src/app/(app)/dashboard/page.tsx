"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  Bot,
  Clock,
  Compass,
  MapPin,
  Navigation,
  Play,
  Route as RouteIcon,
  Share2,
  Sparkles,
} from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import SpatialMap, { MapMarkerPoint, RouteLine } from "@/components/SpatialMap";
import VoiceSearchBar from "@/components/VoiceSearchBar";
import { apiFetch } from "@/lib/api";
import { ParsedVoiceCommand } from "@/lib/voiceParser";

function DashboardContent() {
  const searchParams = useSearchParams();
  const [analytics, setAnalytics] = useState<any>(null);
  const [recentJourneys, setRecentJourneys] = useState<any[]>([]);
  const [activeJourney, setActiveJourney] = useState<any>(null);
  const [savedPlaces, setSavedPlaces] = useState<any[]>([]);
  const [outgoingShares, setOutgoingShares] = useState<any[]>([]);
  const [agentNetwork, setAgentNetwork] = useState<any>(null);
  const [insightsSummary, setInsightsSummary] = useState<string>("");

  const [currentPos, setCurrentPos] = useState<[number, number] | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>("Request location to center map");
  const [destination, setDestination] = useState<{ lat: number; lng: number; name: string } | null>(null);
  const [routes, setRoutes] = useState<RouteLine[]>([]);
  const [etaInfo, setEtaInfo] = useState<any>(null);
  const [nearbyMarkers, setNearbyMarkers] = useState<MapMarkerPoint[]>([]);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [assistantBanner, setAssistantBanner] = useState<string>("");

  const loadDashboardData = useCallback(async () => {
    try {
      const [an, journeys, active, saved, shares, net, ins] = await Promise.all([
        apiFetch("/api/analytics/overview?period=7d"),
        apiFetch("/api/journeys"),
        apiFetch("/api/journeys/active"),
        apiFetch("/api/places/saved"),
        apiFetch("/api/sharing/outgoing"),
        apiFetch("/api/agents/network"),
        apiFetch("/api/agents/assistant/query", {
          method: "POST",
          body: JSON.stringify({ query: "Compare this week's travel with last week" }),
        }).catch(() => null),
      ]);
      setAnalytics(an);
      setRecentJourneys(journeys.slice(0, 5));
      setActiveJourney(active);
      setSavedPlaces(saved);
      setOutgoingShares(shares.filter((s: any) => s.is_active));
      setAgentNetwork(net);
      if (ins?.answer) setInsightsSummary(ins.answer);
    } catch {
      // handled per section
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const requestGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("Geolocation API unavailable in this browser.");
      return;
    }
    setGpsStatus("Requesting browser GPS permission...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCurrentPos([pos.coords.latitude, pos.coords.longitude]);
        setGpsStatus(`Live GPS lock (±${Math.round(pos.coords.accuracy)}m)`);
      },
      (err) => {
        setGpsStatus(`Location unavailable (${err.message}). Map centered on default city.`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  useEffect(() => {
    requestGps();
  }, [requestGps]);

  const selectDestinationAndRoute = useCallback(
    async (lat: number, lng: number, name: string) => {
      setDestination({ lat, lng, name });
      const orig = currentPos || [13.0012, 80.2565];
      try {
        const [rtRes, etaRes] = await Promise.all([
          apiFetch("/api/agents/routes/recommend", {
            method: "POST",
            body: JSON.stringify({
              origin_lat: orig[0],
              origin_lng: orig[1],
              dest_lat: lat,
              dest_lng: lng,
              mode: "driving",
            }),
          }),
          apiFetch("/api/agents/eta/predict", {
            method: "POST",
            body: JSON.stringify({
              origin_lat: orig[0],
              origin_lng: orig[1],
              dest_lat: lat,
              dest_lng: lng,
              destination_name: name,
              transport_mode: "driving",
            }),
          }),
        ]);
        const lines: RouteLine[] = (rtRes?.data?.routes || []).map((r: any) => ({
          coordinates: r.coordinates,
          isRecommended: r.is_recommended,
          label: r.label,
          distanceKm: r.distance_km,
          durationMin: r.duration_minutes,
        }));
        setRoutes(lines);
        setEtaInfo(etaRes?.data || null);
      } catch {
        setRoutes([]);
      }
    },
    [currentPos]
  );

  const handleVoiceOrTextSearch = useCallback(
    async (parsed: ParsedVoiceCommand) => {
      setSearchResults([]);
      setNearbyMarkers([]);
      setAssistantBanner("");

      if (parsed.intent === "nearby_search") {
        const center = currentPos || [13.0827, 80.2707];
        const res = await apiFetch(
          `/api/places/nearby?category=${encodeURIComponent(parsed.targetQuery)}&lat=${center[0]}&lng=${center[1]}`
        );
        const list = res.results || [];
        setSearchResults(list);
        setNearbyMarkers(
          list.map((p: any) => ({
            lat: p.latitude,
            lng: p.longitude,
            label: p.name,
            sublabel: `${p.distance_km} km away`,
            color: "amber",
          }))
        );
        if (!list.length) {
          setAssistantBanner(`No nearby '${parsed.targetQuery}' places returned by OpenStreetMap Nominatim.`);
        }
        return;
      }

      if (parsed.intent === "journey_query") {
        const res = await apiFetch("/api/agents/assistant/query", {
          method: "POST",
          body: JSON.stringify({
            query: parsed.rawText,
            current_lat: currentPos?.[0],
            current_lng: currentPos?.[1],
          }),
        });
        setAssistantBanner(res.answer);
        return;
      }

      // Check saved places first (e.g. "college", "home")
      const savedHit = savedPlaces.find(
        (sp) =>
          sp.name.toLowerCase().includes(parsed.targetQuery.toLowerCase()) ||
          sp.category.toLowerCase() === parsed.targetQuery.toLowerCase()
      );
      if (savedHit) {
        await selectDestinationAndRoute(savedHit.latitude, savedHit.longitude, savedHit.name);
        return;
      }

      const geo = await apiFetch(`/api/places/geocode?q=${encodeURIComponent(parsed.targetQuery)}`);
      const results = geo.results || [];
      setSearchResults(results);
      if (results.length > 0) {
        await selectDestinationAndRoute(results[0].latitude, results[0].longitude, results[0].name);
      } else {
        setAssistantBanner(geo.error || `No destination match found for "${parsed.targetQuery}".`);
      }
    },
    [currentPos, savedPlaces, selectDestinationAndRoute]
  );

  useEffect(() => {
    const q = searchParams.get("search");
    if (q) {
      handleVoiceOrTextSearch({
        rawText: q,
        intent: (searchParams.get("intent") as any) || "destination_search",
        targetQuery: q,
        requiresConfirmation: false,
        language: "en-US",
      });
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const summary = analytics?.summary || {};
  const weeklyChart = analytics?.charts?.daily_distance || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Spatial Intelligence Dashboard</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{gpsStatus}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={requestGps}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:hover:bg-navy-800"
          >
            <Compass className="h-4 w-4 text-azure-500" /> Refresh GPS
          </button>
          <Link
            href="/tracking"
            className="inline-flex items-center gap-1.5 rounded-xl bg-azure-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-azure-500/25 hover:bg-blue-600"
          >
            <Play className="h-3.5 w-3.5" />
            {activeJourney ? "Resume Live Journey" : "Start Journey"}
          </Link>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Distance (7d)</span>
            <RouteIcon className="h-4 w-4 text-azure-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{summary.total_distance_km ?? 0} km</div>
          <div className="mt-1 text-[11px] text-slate-500">Avg {summary.avg_daily_distance_km ?? 0} km/day</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Journeys (7d)</span>
            <Navigation className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{summary.total_journeys ?? 0}</div>
          <div className="mt-1 text-[11px] text-slate-500">{summary.completed_journeys ?? 0} completed</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Avg Journey Time</span>
            <Clock className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-bold">{summary.avg_duration_min ?? 0} min</div>
          <div className="mt-1 text-[11px] text-slate-500">Across completed trips</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Journey Status</span>
            <Activity className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-lg font-bold capitalize">
            {activeJourney ? activeJourney.status : "Not tracking"}
          </div>
          <div className="mt-1 truncate text-[11px] text-slate-500">
            {activeJourney ? activeJourney.title : "Ready to record GPS route"}
          </div>
        </div>
      </div>

      {/* Main Map + Voice Search */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold">Interactive Map & Voice Destination Search</h2>
              {savedPlaces.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {savedPlaces.slice(0, 4).map((sp) => (
                    <button
                      key={sp.id}
                      onClick={() => selectDestinationAndRoute(sp.latitude, sp.longitude, sp.name)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium hover:border-azure-500 hover:text-azure-500 dark:border-slate-700"
                    >
                      <MapPin className="h-3 w-3" /> {sp.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <VoiceSearchBar onExecuteCommand={handleVoiceOrTextSearch} />

            {assistantBanner && (
              <div className="mt-3 rounded-xl border border-azure-500/30 bg-azure-500/10 p-3 text-xs text-slate-800 dark:text-slate-200">
                {assistantBanner}
              </div>
            )}

            {searchResults.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {searchResults.slice(0, 4).map((r, idx) => (
                  <button
                    key={idx}
                    onClick={() => selectDestinationAndRoute(r.latitude, r.longitude, r.name)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs hover:border-azure-500 dark:border-slate-700 dark:bg-navy-950"
                  >
                    <div className="font-semibold">{r.name}</div>
                    {r.distance_km !== undefined && (
                      <div className="text-[10px] text-slate-500">{r.distance_km} km away</div>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-4">
              <SpatialMap
                currentPosition={currentPos}
                destination={destination}
                routes={routes}
                nearbyPlaces={nearbyMarkers}
                savedPlaces={savedPlaces.map((sp) => ({
                  lat: sp.latitude,
                  lng: sp.longitude,
                  label: sp.name,
                  sublabel: sp.category,
                  color: "purple",
                }))}
                heightClass="h-[430px]"
              />
            </div>

            {etaInfo && etaInfo.eta_available && (
              <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3 dark:border-slate-800 dark:bg-navy-950">
                <div>
                  <div className="text-slate-500">Estimated Arrival</div>
                  <div className="text-base font-bold text-azure-500">~{etaInfo.predicted_minutes} min</div>
                </div>
                <div>
                  <div className="text-slate-500">Route Distance</div>
                  <div className="text-base font-bold">{etaInfo.distance_km} km</div>
                </div>
                <div>
                  <div className="text-slate-500">Prediction Model</div>
                  <div className="font-semibold capitalize">{String(etaInfo.model_tier).replaceAll("_", " ")}</div>
                  <div className="text-[10px] text-slate-500">Confidence: {etaInfo.confidence}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Insights, Sharing Status, Agent Network */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Sparkles className="h-4 w-4 text-azure-500" /> AI Travel Insights
              </div>
              <Link href="/assistant" className="text-xs font-medium text-azure-500 hover:underline">
                Ask Assistant
              </Link>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {insightsSummary || "Record journeys to unlock personalized weekly travel habit comparisons."}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Share2 className="h-4 w-4 text-emerald-500" /> Journey Sharing Status
              </div>
              <Link href="/sharing" className="text-xs font-medium text-azure-500 hover:underline">
                Manage
              </Link>
            </div>
            {outgoingShares.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Private mode active. No live location or journey history shares are currently enabled.
              </p>
            ) : (
              <div className="space-y-2">
                {outgoingShares.slice(0, 3).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                  >
                    <div>
                      <div className="font-semibold capitalize">{s.scope.replace("_", " ")}</div>
                      <div className="text-[11px] text-slate-500">{s.recipient_email || "Link token share"}</div>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">
                      Active
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Bot className="h-4 w-4 text-indigo-400" /> Agent Network Status
              </div>
              <Link href="/agents" className="text-xs font-medium text-azure-500 hover:underline">
                Inspect
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(agentNetwork?.agents || []).map((a: any) => (
                <div
                  key={a.name}
                  className="rounded-xl border border-slate-200 p-2 text-[11px] dark:border-slate-800"
                >
                  <div className="truncate font-semibold">{a.title}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-emerald-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {a.status}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: Weekly Analytics + Recent Journeys */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold">Weekly Travel Activity (km)</h3>
            <Link href="/analytics" className="text-xs font-medium text-azure-500 hover:underline">
              Full Analytics
            </Link>
          </div>
          {weeklyChart.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-slate-500">
              No journeys recorded in the last 7 days.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChart}>
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="distance_km" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold">Recent Journeys</h3>
            <Link href="/history" className="text-xs font-medium text-azure-500 hover:underline">
              View All
            </Link>
          </div>
          {recentJourneys.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-slate-500">
              No saved journeys yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentJourneys.map((j) => (
                <Link
                  key={j.id}
                  href={`/history?id=${j.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs transition hover:border-azure-500 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{j.title}</div>
                    <div className="truncate text-[11px] text-slate-500">
                      {j.origin_name || "Origin"} → {j.destination_name || "Destination"}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-bold">{j.distance_km.toFixed(2)} km</div>
                    <div className="text-[11px] text-slate-500">
                      {Math.round(j.duration_seconds / 60)} min · {j.status}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading dashboard...</div>}>
      <DashboardContent />
    </Suspense>
  );
}
