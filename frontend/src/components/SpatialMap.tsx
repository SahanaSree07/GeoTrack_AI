"use client";

import dynamic from "next/dynamic";
import type { SpatialMapProps } from "./SpatialMapInner";

const SpatialMap = dynamic(() => import("./SpatialMapInner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-sm text-slate-500 dark:border-slate-800 dark:bg-navy-900 dark:text-slate-400">
      Loading interactive spatial map...
    </div>
  ),
});

export default SpatialMap;
export type { SpatialMapProps, MapMarkerPoint, RouteLine } from "./SpatialMapInner";
