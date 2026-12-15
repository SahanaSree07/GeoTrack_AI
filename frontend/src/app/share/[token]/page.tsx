"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Compass, Lock, MapPin, ShieldAlert } from "lucide-react";
import SpatialMap from "@/components/SpatialMap";
import { apiFetch, getWsBase } from "@/lib/api";

export default function SharedViewerPage() {
  const params = useParams();
  const token = String(params?.token || "");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [livePos, setLivePos] = useState<[number, number] | null>(null);

  useEffect(() => {
    if (!token) return;
    apiFetch(`/api/sharing/token/${token}`)
      .then((res) => {
        setData(res);
        if (res.live_location?.latitude && res.live_location?.longitude) {
          setLivePos([res.live_location.latitude, res.live_location.longitude]);
        }
      })
      .catch((err: any) => {
        setError(err?.message || "Unable to open share link.");
      });
  }, [token]);

  useEffect(() => {
    if (!token || data?.scope !== "live_location") return;
    const ws = new WebSocket(`${getWsBase()}/ws/share/${token}`);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "location_update") {
          setLivePos([msg.latitude, msg.longitude]);
        }
      } catch {
        // ignore
      }
    };
    return () => ws.close();
  }, [token, data?.scope]);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 dark:bg-navy-950">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-azure-500 text-white">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold">GeoTrack AI · Secure Share Viewer</h1>
              <p className="text-xs text-slate-500">Time-limited, revocable location & journey share</p>
            </div>
          </div>
          <Link href="/login" className="text-xs font-semibold text-azure-500 hover:underline">
            Sign In
          </Link>
        </div>

        {error && (
          <div className="flex items-center gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-500">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <div>
              <div className="font-bold">Access Denied or Expired</div>
              <div className="text-xs">{error}</div>
            </div>
          </div>
        )}

        {data && data.scope === "live_location" && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-navy-900">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">{data.owner_name}&apos;s Live Location</span>
              <span className="text-slate-500">
                Expires {data.expires_at ? new Date(data.expires_at).toLocaleString() : "N/A"}
              </span>
            </div>
            <SpatialMap
              currentPosition={livePos}
              recordedPath={(data.active_journey?.points || []).map((p: any) => [p.latitude, p.longitude])}
              heightClass="h-[420px]"
            />
          </div>
        )}

        {data && data.scope === "journey_history" && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-navy-900">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">
                {data.owner_name} shared {data.journeys?.length || 0} journey(s) ({data.history_filter_type})
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-500">
                <Lock className="h-3.5 w-3.5" /> Scoped Access Only
              </span>
            </div>
            {(data.journeys || []).map((j: any) => (
              <div key={j.id} className="space-y-2 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
                <div className="flex justify-between font-bold">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-azure-500" /> {j.title}
                  </span>
                  <span>
                    {j.distance_km} km · {Math.round(j.duration_seconds / 60)} min
                  </span>
                </div>
                {j.points?.length >= 2 && (
                  <SpatialMap
                    recordedPath={j.points.map((pt: any) => [pt.latitude, pt.longitude])}
                    heightClass="h-[240px]"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
