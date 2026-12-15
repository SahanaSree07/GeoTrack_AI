"use client";

import React from "react";
import { ShieldAlert, Globe, Lock } from "lucide-react";

interface ConsentModalProps {
  open: boolean;
  origin: string;
  purpose: string;
  requestPreview: string;
  onApprove: (shareCoarseLocation: boolean) => void;
  onDecline: () => void;
}

export default function ConsentModal({
  open,
  origin,
  purpose,
  requestPreview,
  onApprove,
  onDecline,
}: ConsentModalProps) {
  const [shareCoarse, setShareCoarse] = React.useState(false);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-navy-900">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold">Open Agentic Web Consent Gate</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Explicit approval required before contacting external agent origin
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-navy-950">
          <div className="flex items-start gap-2">
            <Globe className="mt-0.5 h-4 w-4 shrink-0 text-azure-500" />
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-200">Destination Origin</div>
              <div className="break-all font-mono text-azure-500">{origin}</div>
            </div>
          </div>
          <div>
            <div className="font-semibold text-slate-700 dark:text-slate-200">Purpose</div>
            <div className="text-slate-600 dark:text-slate-300">{purpose}</div>
          </div>
          <div>
            <div className="font-semibold text-slate-700 dark:text-slate-200">Request Payload Preview</div>
            <div className="mt-1 rounded-lg bg-white p-2 font-mono text-[11px] text-slate-700 dark:bg-navy-900 dark:text-slate-300">
              {requestPreview.slice(0, 140)}
            </div>
          </div>
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>sly_data Deny-by-Default:</strong> Auth tokens, BYOK keys, and private journey history are strictly withheld.
            </span>
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={shareCoarse}
            onChange={(e) => setShareCoarse(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-azure-500"
          />
          <span>Share coarse location cell (~1 km rounded) for corridor weather/transit lookup</span>
        </label>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onDecline}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-navy-800"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => onApprove(shareCoarse)}
            className="rounded-xl bg-azure-500 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600"
          >
            Approve & Contact Origin
          </button>
        </div>
      </div>
    </div>
  );
}
