"use client";

import React, { useRef, useState } from "react";
import { Loader2, Mic, MicOff, Search, ShieldAlert, CheckCircle2, AlertCircle } from "lucide-react";
import { parseVoiceCommand, ParsedVoiceCommand } from "@/lib/voiceParser";

export type MicState = "ready" | "listening" | "processing" | "result_found" | "error";

interface VoiceSearchBarProps {
  placeholder?: string;
  onExecuteCommand: (parsed: ParsedVoiceCommand) => Promise<void>;
  compact?: boolean;
}

export default function VoiceSearchBar({
  placeholder = "Search destination or speak: 'Find Chennai Central', 'Show nearby hospitals'...",
  onExecuteCommand,
  compact = false,
}: VoiceSearchBarProps) {
  const [query, setQuery] = useState("");
  const [micState, setMicState] = useState<MicState>("ready");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [pendingShareConfirm, setPendingShareConfirm] = useState<ParsedVoiceCommand | null>(null);
  const recognitionRef = useRef<any>(null);

  const runCommand = async (raw: string) => {
    if (!raw.trim()) return;
    const parsed = parseVoiceCommand(raw);
    if (parsed.requiresConfirmation) {
      setPendingShareConfirm(parsed);
      setMicState("result_found");
      setStatusMessage("Confirmation required before changing sharing permissions.");
      return;
    }

    setMicState("processing");
    setStatusMessage(`Interpreting (${parsed.intent.replace("_", " ")}): "${parsed.targetQuery}"`);
    try {
      await onExecuteCommand(parsed);
      setMicState("result_found");
      setStatusMessage(`Result found for "${parsed.targetQuery}"`);
    } catch (err: any) {
      setMicState("error");
      setStatusMessage(err?.message || "Could not process search request.");
    }
  };

  const handleVoiceClick = () => {
    if (micState === "listening" && recognitionRef.current) {
      recognitionRef.current.stop();
      setMicState("ready");
      return;
    }

    const SpeechRec =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRec) {
      setMicState("error");
      setStatusMessage("Web Speech API is not supported in this browser. Use text search instead.");
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    let finalTranscript = "";
    setMicState("listening");
    setStatusMessage("Listening... speak naturally");

    recognition.onresult = (event: any) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const txt = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += txt;
        } else {
          interim += txt;
        }
      }
      setQuery((finalTranscript || interim).trim());
    };

    recognition.onerror = (event: any) => {
      setMicState("error");
      setStatusMessage(`Speech recognition error (${event.error}). Try typing your query.`);
    };

    recognition.onend = () => {
      const spoken = finalTranscript.trim() || query.trim();
      if (spoken) {
        runCommand(spoken);
      } else {
        setMicState("ready");
        setStatusMessage("");
      }
    };

    recognition.start();
  };

  const stateBadge: Record<MicState, { label: string; cls: string }> = {
    ready: { label: "Ready", cls: "bg-slate-100 text-slate-600 dark:bg-navy-800 dark:text-slate-300" },
    listening: { label: "Listening", cls: "bg-rose-500/15 text-rose-500 animate-pulse" },
    processing: { label: "Processing", cls: "bg-amber-500/15 text-amber-500" },
    result_found: { label: "Result found", cls: "bg-emerald-500/15 text-emerald-500" },
    error: { label: "Error", cls: "bg-red-500/15 text-red-500" },
  };

  return (
    <div className="w-full space-y-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runCommand(query);
        }}
        className={`flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 shadow-sm transition focus-within:border-azure-500 focus-within:ring-2 focus-within:ring-azure-500/20 dark:border-slate-700/80 dark:bg-navy-900 ${
          compact ? "py-1.5" : "py-2.5"
        }`}
      >
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none dark:text-slate-100"
        />
        <span className={`hidden sm:inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${stateBadge[micState].cls}`}>
          {stateBadge[micState].label}
        </span>
        <button
          type="button"
          onClick={handleVoiceClick}
          title="Voice location search"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
            micState === "listening"
              ? "bg-rose-600 text-white shadow-md shadow-rose-600/30"
              : "bg-slate-100 text-slate-700 hover:bg-azure-500 hover:text-white dark:bg-navy-800 dark:text-slate-200"
          }`}
        >
          {micState === "processing" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : micState === "listening" ? (
            <MicOff className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>
        <button
          type="submit"
          className="rounded-lg bg-azure-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-600"
        >
          Go
        </button>
      </form>

      {statusMessage && (
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          {micState === "result_found" && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
          {micState === "error" && <AlertCircle className="h-3.5 w-3.5 text-red-500" />}
          <span>{statusMessage}</span>
        </div>
      )}

      {pendingShareConfirm && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              Sensitive voice command detected: <strong>&ldquo;{pendingShareConfirm.rawText}&rdquo;</strong>. GeoTrack never shares your location automatically. Confirm?
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const cmd = pendingShareConfirm;
                setPendingShareConfirm(null);
                await onExecuteCommand(cmd);
              }}
              className="rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700"
            >
              Confirm & Review Sharing
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingShareConfirm(null);
                setStatusMessage("Sharing command cancelled.");
              }}
              className="rounded-lg border border-slate-300 px-3 py-1 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-navy-800"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
