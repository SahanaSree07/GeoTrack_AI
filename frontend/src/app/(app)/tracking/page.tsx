"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Compass, Navigation, Pause, Play, Square, Wifi, WifiOff } from "lucide-react";
import SpatialMap from "@/components/SpatialMap";
import { apiFetch, getWsBase } from "@/lib/api";

type TrackingStatus = "not_tracking" | "active" | "paused" | "completed";

export default function LiveTrackingPage() {
  const [status, setStatus] = useState<TrackingStatus>("not_tracking");
  const [activeJourney, setActiveJourney] = useState<any>(null);
  const [title, setTitle] = useState("Home to College Commute");
  const [originName, setOriginName] = useState("Current GPS Location");
  const [destinationName, setDestinationName] = useState("");
  const [transportMode, setTransportMode] = useState("driving");
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [speedKmh, setSpeedKmh] = useState<number>(0);
  const [path, setPath] = useState<[number, number][]>([]);
  const [gpsError, setGpsError] = useState<string>("");
  const [online, setOnline] = useState<boolean>(true);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const watchIdRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  const loadExistingActive = useCallback(async () => {
    try {
      const active = await apiFetch("/api/journeys/active");
      if (active) {
        setActiveJourney(active);
        setStatus(active.status === "paused" ? "paused" : "active");
        setElapsedSec(active.duration_seconds || 0);
        const pts: [number, number][] = (active.points || []).map((p: any) => [p.latitude, p.longitude]);
        setPath(pts);
        if (pts.length > 0) setCoords(pts[pts.length - 1]);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadExistingActive();
  }, [loadExistingActive]);

  // Live timer tick when active
  useEffect(() => {
    if (status !== "active") return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [status]);

  // Connect WebSocket when activeJourney exists
  useEffect(() => {
    if (!activeJourney?.id) return;
    const ws = new WebSocket(`${getWsBase()}/ws/tracking/${activeJourney.id}`);
    wsRef.current = ws;
    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "location_update") {
          setActiveJourney((prev: any) =>
            prev
              ? {
                  ...prev,
                  distance_km: msg.distance_km,
                  avg_speed_kmh: msg.avg_speed_kmh,
                  duration_seconds: msg.duration_seconds,
                }
              : prev
          );
        }
      } catch {
        // ignore
      }
    };
    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [activeJourney?.id]);

  // Manage navigator.geolocation.watchPosition while status === "active"
  useEffect(() => {
    if (status !== "active" || !activeJourney?.id) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (!navigator.geolocation) {
      setGpsError("Browser Geolocation API is unavailable. Cannot track live GPS.");
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = pos.coords.accuracy;
        const spd = pos.coords.speed !== null && pos.coords.speed >= 0 ? pos.coords.speed * 3.6 : 0;

        setCoords([lat, lng]);
        setAccuracy(acc);
        setSpeedKmh(Number(spd.toFixed(1)));
        if (acc > 120) {
          setGpsError(`Low GPS accuracy (±${Math.round(acc)}m). Readings may be coarse.`);
        } else {
          setGpsError("");
        }

        setPath((prev) => [...prev, [lat, lng]]);

        if (navigator.onLine) {
          try {
            await apiFetch(`/api/journeys/${activeJourney.id}/points`, {
              method: "POST",
              body: JSON.stringify({
                latitude: lat,
                longitude: lng,
                accuracy_m: acc,
                speed_kmh: spd > 0 ? spd : undefined,
                heading: pos.coords.heading ?? undefined,
                altitude_m: pos.coords.altitude ?? undefined,
              }),
            });
            const updated = await apiFetch(`/api/journeys/${activeJourney.id}`);
            setActiveJourney(updated);
          } catch (err: any) {
            setGpsError(err?.message || "Failed to sync GPS point.");
          }
        }
      },
      (err) => {
        setGpsError(`GPS permission/signal error: ${err.message}. Tracking cannot record coordinates until permission is granted.`);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [status, activeJourney?.id]);

  const handleStart = () => {
    setGpsError("");
    if (!navigator.geolocation) {
      setGpsError("Browser Geolocation API is unavailable in this environment.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords([lat, lng]);
        setAccuracy(pos.coords.accuracy);
        try {
          const created = await apiFetch("/api/journeys/start", {
            method: "POST",
            body: JSON.stringify({
              title,
              origin_name: originName,
              origin_lat: lat,
              origin_lng: lng,
              destination_name: destinationName || undefined,
              transport_mode: transportMode,
            }),
          });
          setActiveJourney(created);
          setPath([[lat, lng]]);
          setElapsedSec(0);
          setStatus("active");
        } catch (err: any) {
          setGpsError(err?.message || "Failed to start journey.");
        }
      },
      (err) => {
        setGpsError(`Location permission denied or unavailable (${err.message}). GeoTrack will not pretend to track without real GPS permission.`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePause = async () => {
    if (!activeJourney) return;
    const res = await apiFetch(`/api/journeys/${activeJourney.id}/pause`, { method: "POST" });
    setActiveJourney(res);
    setStatus("paused");
  };

  const handleResume = async () => {
    if (!activeJourney) return;
    const res = await apiFetch(`/api/journeys/${activeJourney.id}/resume`, { method: "POST" });
    setActiveJourney(res);
    setStatus("active");
  };

  const handleEnd = async () => {
    if (!activeJourney) return;
    const res = await apiFetch(`/api/journeys/${activeJourney.id}/end`, {
      method: "POST",
      body: JSON.stringify({
        destination_name: destinationName || activeJourney.destination_name || "Completed Destination",
        destination_lat: coords?.[0],
        destination_lng: coords?.[1],
      }),
    });
    setActiveJourney(res);
    setStatus("completed");
  };

  const statusMeta: Record<TrackingStatus, { label: string; cls: string }> = {
    not_tracking: { label: "Not tracking", cls: "bg-slate-200 text-slate-700 dark:bg-navy-800 dark:text-slate-300" },
    active: { label: "Tracking active", cls: "bg-emerald-500/15 text-emerald-500" },
    paused: { label: "Tracking paused", cls: "bg-amber-500/15 text-amber-500" },
    completed: { label: "Journey completed", cls: "bg-azure-500/15 text-azure-500" },
  };

  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Live GPS Tracking</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real browser Geolocation API tracking with live polyline path & WebSocket sync
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${statusMeta[status].cls}`}>
            <span className="h-2 w-2 rounded-full bg-current" />
            {statusMeta[status].label}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-xs dark:border-slate-700">
            {online ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : <WifiOff className="h-3.5 w-3.5 text-rose-500" />}
            {online ? (wsConnected ? "Live WS" : "Online") : "Offline"}
          </span>
        </div>
      </div>

      {gpsError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{gpsError}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <h2 className="text-sm font-bold">Journey Controls</h2>

          <div className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold">Journey Title</label>
              <input
                type="text"
                disabled={status === "active" || status === "paused"}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Origin Name</label>
              <input
                type="text"
                disabled={status === "active" || status === "paused"}
                value={originName}
                onChange={(e) => setOriginName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Destination Name</label>
              <input
                type="text"
                value={destinationName}
                onChange={(e) => setDestinationName(e.target.value)}
                placeholder="e.g. College Campus"
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Transport Mode</label>
              <select
                disabled={status === "active" || status === "paused"}
                value={transportMode}
                onChange={(e) => setTransportMode(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-navy-950"
              >
                <option value="driving">Driving</option>
                <option value="walking">Walking</option>
                <option value="cycling">Cycling</option>
                <option value="transit">Transit</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {(status === "not_tracking" || status === "completed") && (
              <button
                onClick={handleStart}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Play className="h-4 w-4" /> Start Journey
              </button>
            )}
            {status === "active" && (
              <button
                onClick={handlePause}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <Pause className="h-4 w-4" /> Pause
              </button>
            )}
            {status === "paused" && (
              <button
                onClick={handleResume}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-azure-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-600"
              >
                <Play className="h-4 w-4" /> Resume
              </button>
            )}
            {(status === "active" || status === "paused") && (
              <button
                onClick={handleEnd}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Square className="h-4 w-4" /> End Journey
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
              <div className="text-slate-500">Distance</div>
              <div className="mt-1 text-base font-bold">{(activeJourney?.distance_km ?? 0).toFixed(2)} km</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
              <div className="text-slate-500">Duration</div>
              <div className="mt-1 text-base font-bold">{fmtTime(elapsedSec)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
              <div className="text-slate-500">Current Speed</div>
              <div className="mt-1 text-base font-bold">{speedKmh} km/h</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
              <div className="text-slate-500">GPS Coordinates</div>
              <div className="mt-1 font-mono text-[11px] font-semibold">
                {coords ? `${coords[0].toFixed(4)}, ${coords[1].toFixed(4)}` : "Waiting GPS"}
              </div>
              {accuracy !== null && <div className="text-[10px] text-slate-500">±{Math.round(accuracy)}m</div>}
            </div>
          </div>

          {status === "completed" && activeJourney && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-500">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Journey saved to database ({activeJourney.distance_km.toFixed(2)} km).</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Navigation className="h-4 w-4 text-azure-500" /> Live Route Polyline
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Compass className="h-3.5 w-3.5" /> {path.length} GPS point(s)
              </span>
            </div>
            <SpatialMap currentPosition={coords} recordedPath={path} heightClass="h-[480px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
