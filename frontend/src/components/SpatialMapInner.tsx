"use client";

import React, { useEffect } from "react";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap, CircleMarker } from "react-leaflet";
import L from "leaflet";

export interface MapMarkerPoint {
  lat: number;
  lng: number;
  label: string;
  sublabel?: string;
  color?: "blue" | "red" | "emerald" | "amber" | "purple";
}

export interface RouteLine {
  coordinates: [number, number][];
  isRecommended?: boolean;
  label?: string;
  distanceKm?: number;
  durationMin?: number;
}

export interface SpatialMapProps {
  center?: [number, number];
  zoom?: number;
  currentPosition?: [number, number] | null;
  destination?: { lat: number; lng: number; name: string } | null;
  recordedPath?: [number, number][];
  routes?: RouteLine[];
  savedPlaces?: MapMarkerPoint[];
  nearbyPlaces?: MapMarkerPoint[];
  heightClass?: string;
}

function makePin(hex: string) {
  return L.divIcon({
    className: "custom-geotrack-pin",
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:${hex};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.45);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

const ICONS = {
  blue: makePin("#2563eb"),
  red: makePin("#ef4444"),
  emerald: makePin("#10b981"),
  amber: makePin("#f59e0b"),
  purple: makePin("#8b5cf6"),
};

function RecenterHelper({ target }: { target: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(target, map.getZoom(), { animate: true });
  }, [target[0], target[1], map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function SpatialMapInner({
  center,
  zoom = 13,
  currentPosition,
  destination,
  recordedPath = [],
  routes = [],
  savedPlaces = [],
  nearbyPlaces = [],
  heightClass = "h-[420px]",
}: SpatialMapProps) {
  const effectiveCenter: [number, number] =
    center ||
    currentPosition ||
    (destination ? [destination.lat, destination.lng] : null) ||
    (recordedPath.length > 0 ? recordedPath[recordedPath.length - 1] : null) ||
    [13.0827, 80.2707];

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 ${heightClass}`}>
      <MapContainer center={effectiveCenter} zoom={zoom} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterHelper target={effectiveCenter} />

        {currentPosition && (
          <>
            <CircleMarker
              center={currentPosition}
              radius={14}
              pathOptions={{ color: "#3b82f6", fillColor: "#3b82f6", fillOpacity: 0.2, weight: 1 }}
            />
            <Marker position={currentPosition} icon={ICONS.blue}>
              <Popup>
                <div className="text-xs font-semibold">Current Location</div>
                <div className="text-[11px] text-slate-600">
                  {currentPosition[0].toFixed(5)}, {currentPosition[1].toFixed(5)}
                </div>
              </Popup>
            </Marker>
          </>
        )}

        {destination && (
          <Marker position={[destination.lat, destination.lng]} icon={ICONS.red}>
            <Popup>
              <div className="text-xs font-semibold">{destination.name}</div>
              <div className="text-[11px] text-slate-600">Destination</div>
            </Popup>
          </Marker>
        )}

        {recordedPath.length >= 2 && (
          <Polyline
            positions={recordedPath}
            pathOptions={{ color: "#10b981", weight: 5, opacity: 0.9 }}
          />
        )}

        {routes.map((rt, idx) => (
          <Polyline
            key={idx}
            positions={rt.coordinates}
            pathOptions={{
              color: rt.isRecommended ? "#2563eb" : "#64748b",
              weight: rt.isRecommended ? 5 : 3,
              dashArray: rt.isRecommended ? undefined : "6 6",
              opacity: rt.isRecommended ? 0.9 : 0.7,
            }}
          >
            {rt.label && (
              <Popup>
                <div className="text-xs font-semibold">{rt.label}</div>
                {rt.distanceKm !== undefined && (
                  <div className="text-[11px]">
                    {rt.distanceKm} km · ~{rt.durationMin} min
                  </div>
                )}
              </Popup>
            )}
          </Polyline>
        ))}

        {savedPlaces.map((sp, idx) => (
          <Marker key={`sp-${idx}`} position={[sp.lat, sp.lng]} icon={ICONS[sp.color || "purple"]}>
            <Popup>
              <div className="text-xs font-semibold">{sp.label}</div>
              {sp.sublabel && <div className="text-[11px] text-slate-600">{sp.sublabel}</div>}
            </Popup>
          </Marker>
        ))}

        {nearbyPlaces.map((np, idx) => (
          <Marker key={`np-${idx}`} position={[np.lat, np.lng]} icon={ICONS[np.color || "amber"]}>
            <Popup>
              <div className="text-xs font-semibold">{np.label}</div>
              {np.sublabel && <div className="text-[11px] text-slate-600">{np.sublabel}</div>}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
