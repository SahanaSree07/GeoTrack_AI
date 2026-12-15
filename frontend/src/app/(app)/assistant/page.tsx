"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bot, Cpu, Send, Sparkles } from "lucide-react";
import VoiceSearchBar from "@/components/VoiceSearchBar";
import SpatialMap from "@/components/SpatialMap";
import { apiFetch } from "@/lib/api";
import { ParsedVoiceCommand } from "@/lib/voiceParser";

const SAMPLE_PROMPTS = [
  "Where am I currently?",
  "How far have I travelled today?",
  "Show my last five journeys.",
  "What is my most frequently visited destination?",
  "Compare this week's travel with last week.",
  "Suggest a better route to Chennai Central.",
];

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
  agentsInvoked?: string[];
  synthesisMode?: string;
  agentResults?: any[];
  nearbyPlaces?: any[];
  resolvedDestination?: any;
}

function SmartAssistantContent() {
  const searchParams = useSearchParams();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [currentPos, setCurrentPos] = useState<[number, number] | null>(null);

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCurrentPos([pos.coords.latitude, pos.coords.longitude]),
        () => {}
      );
    }
  }, []);

  const sendQuery = async (queryText: string, confirmSensitive = false) => {
    if (!queryText.trim()) return;
    setTurns((prev) => [...prev, { role: "user", text: queryText }]);
    setInput("");
    setLoading(true);
    try {
      let byok: any = {};
      try {
        byok = JSON.parse(localStorage.getItem("geotrack_byok_config") || "{}");
      } catch {
        byok = {};
      }
      const res = await apiFetch("/api/agents/assistant/query", {
        method: "POST",
        body: JSON.stringify({
          query: queryText,
          current_lat: currentPos?.[0],
          current_lng: currentPos?.[1],
          confirm_sensitive_action: confirmSensitive,
          llm_api_key: byok.apiKey || undefined,
          llm_base_url: byok.baseUrl || undefined,
          llm_model: byok.model || undefined,
        }),
      });
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.answer,
          agentsInvoked: res.agents_invoked,
          synthesisMode: res.synthesis_mode,
          agentResults: res.agent_results,
          nearbyPlaces: res.nearby_places,
          resolvedDestination: res.resolved_destination,
        },
      ]);
    } catch (err: any) {
      setTurns((prev) => [
        ...prev,
        { role: "assistant", text: `Error: ${err?.message || "Assistant request failed."}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const q = searchParams.get("q");
    if (q) sendQuery(q);
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleVoice = async (parsed: ParsedVoiceCommand) => {
    await sendQuery(parsed.rawText, parsed.requiresConfirmation);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Smart Journey Assistant</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Conversational multi-agent coordinator grounded in your real GPS state and journey database
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-navy-900">
        <VoiceSearchBar
          placeholder="Ask by voice or text (e.g. 'Compare this week with last week')"
          onExecuteCommand={handleVoice}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {SAMPLE_PROMPTS.map((p) => (
            <button
              key={p}
              onClick={() => sendQuery(p)}
              className="rounded-full border border-slate-200 px-3 py-1 text-[11px] font-medium hover:border-azure-500 hover:text-azure-500 dark:border-slate-700"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {turns.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500 dark:border-slate-700">
            <Sparkles className="mx-auto mb-2 h-6 w-6 text-azure-500" />
            Ask a question above. The Central Agent Coordinator will dispatch the right specialized agents and cite their outputs.
          </div>
        )}

        {turns.map((t, idx) => (
          <div
            key={idx}
            className={`rounded-2xl border p-5 ${
              t.role === "user"
                ? "ml-auto max-w-2xl border-azure-500/30 bg-azure-500/10"
                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-navy-900"
            }`}
          >
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold">
                {t.role === "assistant" ? <Bot className="h-4 w-4 text-azure-500" /> : null}
                {t.role === "user" ? "You" : "GeoTrack Multi-Agent Coordinator"}
              </span>
              {t.synthesisMode && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-navy-800 dark:text-slate-300">
                  {t.synthesisMode}
                </span>
              )}
            </div>

            <p className="text-sm leading-relaxed">{t.text}</p>

            {t.agentsInvoked && t.agentsInvoked.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {t.agentsInvoked.map((ag) => (
                  <span
                    key={ag}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-400"
                  >
                    <Cpu className="h-3 w-3" /> {ag}
                  </span>
                ))}
              </div>
            )}

            {t.resolvedDestination && (
              <div className="mt-4">
                <SpatialMap
                  currentPosition={currentPos}
                  destination={{
                    lat: t.resolvedDestination.latitude,
                    lng: t.resolvedDestination.longitude,
                    name: t.resolvedDestination.name,
                  }}
                  routes={
                    (t.agentResults?.find((r) => r.agent === "RouteRecommendationAgent")?.data?.routes || []).map(
                      (r: any) => ({
                        coordinates: r.coordinates,
                        isRecommended: r.is_recommended,
                        label: r.label,
                        distanceKm: r.distance_km,
                        durationMin: r.duration_minutes,
                      })
                    )
                  }
                  heightClass="h-[260px]"
                />
              </div>
            )}

            {t.agentResults && t.agentResults.length > 0 && (
              <details className="mt-3 text-xs">
                <summary className="cursor-pointer font-semibold text-slate-500 hover:text-azure-500">
                  Inspect raw structured outputs from {t.agentResults.length} agent(s)
                </summary>
                <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-slate-50 p-3 text-[11px] dark:bg-navy-950">
                  {JSON.stringify(t.agentResults, null, 2)}
                </pre>
              </details>
            )}
          </div>
        ))}

        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-900">
            Coordinating specialized agents...
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuery(input);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a follow-up question..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-navy-900"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-azure-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
        >
          <Send className="h-4 w-4" /> Send
        </button>
      </form>
    </div>
  );
}

export default function SmartAssistantPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading assistant...</div>}>
      <SmartAssistantContent />
    </Suspense>
  );
}
