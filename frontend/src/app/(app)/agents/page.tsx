"use client";

import React, { useCallback, useEffect, useState } from "react";
import Script from "next/script";
import { Activity, Bot, ExternalLink, Globe, Key, Play, Plus, ShieldCheck, Trash2 } from "lucide-react";
import ConsentModal from "@/components/ConsentModal";
import { apiFetch } from "@/lib/api";

declare global {
  interface Window {
    GeoTrackOAWRuntime?: {
      validateNetwork: (net: any) => any;
      loadPeerNetwork: (baseUrl: string, netName?: string) => Promise<any>;
      runNetworkInBrowser: (opts: any) => Promise<any>;
    };
  }
}

export default function AgentNetworkPage() {
  const [networkData, setNetworkData] = useState<any>(null);
  const [peersData, setPeersData] = useState<any>(null);

  // External peer registration
  const [peerName, setPeerName] = useState("Transit & Weather Dev Test Peer");
  const [peerUrl, setPeerUrl] = useState(
    process.env.NEXT_PUBLIC_DEFAULT_PEER_URL || "http://localhost:8002"
  );
  const [discoveryPreview, setDiscoveryPreview] = useState<any>(null);
  const [peerError, setPeerError] = useState("");
  const [peerMsg, setPeerMsg] = useState("");

  // Consent-gated invocation
  const [selectedPeer, setSelectedPeer] = useState<any>(null);
  const [peerQuery, setPeerQuery] = useState("Check corridor weather and transit conditions near Adyar, Chennai.");
  const [consentOpen, setConsentOpen] = useState(false);
  const [peerCallResult, setPeerCallResult] = useState<any>(null);

  // Browser Runtime + BYOK settings (client-side only!)
  const [byokBaseUrl, setByokBaseUrl] = useState("https://api.openai.com/v1");
  const [byokModel, setByokModel] = useState("gpt-4o-mini");
  const [byokKey, setByokKey] = useState("");
  const [browserRunResult, setBrowserRunResult] = useState<any>(null);

  const loadAll = useCallback(async () => {
    try {
      const [net, peers] = await Promise.all([
        apiFetch("/api/agents/network"),
        apiFetch("/api/open-agentic/peers"),
      ]);
      setNetworkData(net);
      setPeersData(peers);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadAll();
    try {
      const saved = JSON.parse(localStorage.getItem("geotrack_byok_config") || "{}");
      if (saved.baseUrl) setByokBaseUrl(saved.baseUrl);
      if (saved.model) setByokModel(saved.model);
      if (saved.apiKey) setByokKey(saved.apiKey);
    } catch {
      // ignore
    }
  }, [loadAll]);

  const saveByokConfig = () => {
    localStorage.setItem(
      "geotrack_byok_config",
      JSON.stringify({ baseUrl: byokBaseUrl, model: byokModel, apiKey: byokKey })
    );
    setPeerMsg("BYOK settings saved strictly in browser localStorage (never sent to external peer sites).");
  };

  const handleDiscover = async () => {
    setPeerError("");
    setDiscoveryPreview(null);
    try {
      const res = await apiFetch("/api/open-agentic/discover", {
        method: "POST",
        body: JSON.stringify({ name: peerName, base_url: peerUrl }),
      });
      setDiscoveryPreview(res);
    } catch (err: any) {
      setPeerError(err?.message || "Peer discovery failed.");
    }
  };

  const handleRegisterPeer = async () => {
    setPeerError("");
    setPeerMsg("");
    try {
      await apiFetch("/api/open-agentic/peers", {
        method: "POST",
        body: JSON.stringify({ name: peerName, base_url: peerUrl }),
      });
      setPeerMsg(`Registered & verified peer '${peerName}'.`);
      setDiscoveryPreview(null);
      await loadAll();
    } catch (err: any) {
      setPeerError(err?.message || "Failed to register peer.");
    }
  };

  const handleDeletePeer = async (id: string) => {
    await apiFetch(`/api/open-agentic/peers/${id}`, { method: "DELETE" });
    await loadAll();
  };

  const handleConsentApproved = async (shareCoarse: boolean) => {
    setConsentOpen(false);
    if (!selectedPeer) return;
    setPeerError("");
    try {
      let coarseLat: number | undefined;
      let coarseLng: number | undefined;
      if (shareCoarse && typeof navigator !== "undefined" && navigator.geolocation) {
        await new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              coarseLat = Number(pos.coords.latitude.toFixed(2));
              coarseLng = Number(pos.coords.longitude.toFixed(2));
              resolve();
            },
            () => resolve(),
            { timeout: 4000 }
          );
        });
      }

      const res = await apiFetch("/api/open-agentic/invoke", {
        method: "POST",
        body: JSON.stringify({
          peer_id: selectedPeer.id,
          query: peerQuery,
          consent_granted: true,
          share_coarse_location: shareCoarse,
          coarse_lat: coarseLat,
          coarse_lng: coarseLng,
        }),
      });
      setPeerCallResult(res);

      // Also run portable network graph inside the browser OAW MVP 0.3 Runtime!
      if (window.GeoTrackOAWRuntime && selectedPeer.endpoint_url) {
        try {
          const loaded = await window.GeoTrackOAWRuntime.loadPeerNetwork(
            selectedPeer.endpoint_url,
            selectedPeer.network_name
          );
          const runtimeOut = await window.GeoTrackOAWRuntime.runNetworkInBrowser({
            network: loaded.network,
            frontAgentName: selectedPeer.front_man,
            query: peerQuery,
            byokConfig: { baseUrl: byokBaseUrl, model: byokModel, apiKey: byokKey },
            slyData: { private_jwt: "REDACTED", exact_home_gps: "REDACTED" },
            consentApproved: true,
          });
          setBrowserRunResult(runtimeOut);
        } catch (rtErr: any) {
          setBrowserRunResult({ error: rtErr?.message || "Browser runtime note" });
        }
      }

      await loadAll();
    } catch (err: any) {
      setPeerError(err?.message || "Peer invocation failed.");
    }
  };

  return (
    <div className="space-y-6">
      <Script src="/runtime/oaw-runtime.js" strategy="afterInteractive" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI Agent Network & Open Agentic Web</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            6 internal spatial agents, central coordinator, portable MVP 0.3 runtime, and consent-gated external peers
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <a
            href="/agent-manifest.json"
            target="_blank"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono hover:border-azure-500 dark:border-slate-700 dark:bg-navy-900"
          >
            agent-manifest.json <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="/geotrack_spatial.network.json"
            target="_blank"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono hover:border-azure-500 dark:border-slate-700 dark:bg-navy-900"
          >
            geotrack_spatial.network.json <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* 6 Internal Agents */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(networkData?.agents || []).map((ag: any) => (
          <div
            key={ag.name}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold">
                <Bot className="h-4 w-4 text-azure-500" />
                <span className="text-sm">{ag.title}</span>
              </div>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">
                {ag.status}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{ag.role}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(ag.capabilities || []).map((c: string) => (
                <span
                  key={c}
                  className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[10px] dark:bg-navy-950"
                >
                  {c}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Open Agentic Web Federation & BYOK */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Globe className="h-4 w-4 text-azure-500" /> Discover & Connect External Peer Networks
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-semibold text-slate-500">Quick Presets:</div>
            <div className="flex flex-wrap gap-2">
              {(peersData?.recommended_directory || []).map((item: any) => (
                <button
                  key={item.base_url}
                  onClick={() => {
                    setPeerName(item.name);
                    setPeerUrl(item.base_url);
                  }}
                  className="rounded-xl border border-slate-200 px-2.5 py-1 text-[11px] hover:border-azure-500 dark:border-slate-700"
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <input
              type="text"
              value={peerName}
              onChange={(e) => setPeerName(e.target.value)}
              placeholder="Peer display name"
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700"
            />
            <input
              type="url"
              value={peerUrl}
              onChange={(e) => setPeerUrl(e.target.value)}
              placeholder="https://peer-origin.example"
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 font-mono dark:border-slate-700"
            />
            <div className="flex gap-2">
              <button
                onClick={handleDiscover}
                className="flex-1 rounded-xl border border-azure-500 py-2 font-semibold text-azure-500 hover:bg-azure-500/10"
              >
                Discover & Verify Spec
              </button>
              <button
                onClick={handleRegisterPeer}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-azure-500 py-2 font-semibold text-white hover:bg-blue-600"
              >
                <Plus className="h-3.5 w-3.5" /> Register Peer
              </button>
            </div>
          </div>

          {peerError && (
            <div className="rounded-xl bg-rose-500/10 p-3 text-xs text-rose-500">{peerError}</div>
          )}
          {peerMsg && (
            <div className="rounded-xl bg-emerald-500/10 p-3 text-xs text-emerald-500">{peerMsg}</div>
          )}

          {discoveryPreview && (
            <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
              <div className="flex items-center justify-between font-bold">
                <span>{discoveryPreview.brand}</span>
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] text-amber-500">
                  {discoveryPreview.peer_classification}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Front agent: <span className="font-mono">{discoveryPreview.front_man}</span> · Capabilities:{" "}
                {(discoveryPreview.capabilities || []).join(", ")}
              </div>
              <div className="space-y-1">
                {(discoveryPreview.checks || []).map((chk: any, i: number) => (
                  <div key={i} className="flex items-center gap-1.5 text-[11px] text-emerald-500">
                    <ShieldCheck className="h-3.5 w-3.5" /> {chk.check}: {chk.detail}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Visitor BYOK Settings */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Key className="h-4 w-4 text-amber-500" /> Browser BYOK AI Model Settings (MVP 0.3)
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure your own OpenAI, Mozilla Otari, or OpenRouter endpoint. Credentials stay in browser localStorage and are never transmitted to peer sites.
          </p>
          <div className="space-y-2 text-xs">
            <div>
              <label className="mb-1 block font-semibold">LLM Router Base URL</label>
              <input
                type="url"
                value={byokBaseUrl}
                onChange={(e) => setByokBaseUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 font-mono dark:border-slate-700"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Model Name</label>
              <input
                type="text"
                value={byokModel}
                onChange={(e) => setByokModel(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 font-mono dark:border-slate-700"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Visitor API Key (Optional)</label>
              <input
                type="password"
                value={byokKey}
                onChange={(e) => setByokKey(e.target.value)}
                placeholder="sk-... (kept locally in browser)"
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 font-mono dark:border-slate-700"
              />
            </div>
            <button
              onClick={saveByokConfig}
              className="w-full rounded-xl border border-slate-300 py-2 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-navy-800"
            >
              Save Browser BYOK Settings
            </button>
          </div>
        </div>
      </div>

      {/* Connected Peers & Invocation */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
        <h2 className="mb-4 text-sm font-bold">Registered External Peers (Consent-Gated Communication)</h2>
        {(peersData?.registered_peers || []).length === 0 ? (
          <div className="text-xs text-slate-500">
            No peers registered yet. Click <strong>Register Peer</strong> above (for example, the Local Development Test Agent on port 8002 or CarbonPulse Oracle).
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={peerQuery}
                onChange={(e) => setPeerQuery(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-xs dark:border-slate-700"
                placeholder="Request to send to selected peer..."
              />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {(peersData?.registered_peers || []).map((p: any) => (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{p.name}</span>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-500">
                        {p.agent_type === "dev_test_peer" ? "Development Test Agent" : "External Peer"}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-azure-500">{p.endpoint_url}</div>
                    <p className="mt-1 text-slate-500">{p.description}</p>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      onClick={() => {
                        setSelectedPeer(p);
                        setConsentOpen(true);
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-azure-500 px-3 py-1.5 font-semibold text-white hover:bg-blue-600"
                    >
                      <Play className="h-3.5 w-3.5" /> Ask Peer (Consent Gate)
                    </button>
                    <button
                      onClick={() => handleDeletePeer(p.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {(peerCallResult || browserRunResult) && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {peerCallResult && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-navy-950">
                <div className="mb-2 font-bold">MCP / Peer Response</div>
                <pre className="max-h-60 overflow-auto text-[11px]">
                  {JSON.stringify(peerCallResult, null, 2)}
                </pre>
              </div>
            )}
            {browserRunResult && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-navy-950">
                <div className="mb-2 font-bold">Browser OAW Runtime Execution Trace</div>
                <pre className="max-h-60 overflow-auto text-[11px]">
                  {JSON.stringify(browserRunResult, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Communication & Task History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold">
            <Activity className="h-4 w-4 text-emerald-500" /> Recent Agent Tasks
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
            {(networkData?.recent_tasks || []).map((t: any) => (
              <div key={t.id} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="flex justify-between font-semibold">
                  <span>
                    {t.agent_name} · <span className="text-azure-500">{t.intent}</span>
                  </span>
                  <span className="text-slate-500">{t.duration_ms} ms</span>
                </div>
                <div className="mt-1 truncate text-[11px] text-slate-500">
                  {t.output_payload?.summary}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-navy-900">
          <h3 className="mb-3 text-sm font-bold">Inter-Agent & Cross-Origin Communication Log</h3>
          <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
            {(networkData?.communication_history || []).map((c: any) => (
              <div key={c.id} className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
                <div className="flex justify-between font-semibold">
                  <span>
                    {c.source_agent} → {c.target_agent}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-navy-800">
                    {c.protocol}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">{c.response_summary}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ConsentModal
        open={consentOpen}
        origin={selectedPeer?.endpoint_url || ""}
        purpose={`Send spatial query to ${selectedPeer?.name || "peer"}`}
        requestPreview={peerQuery}
        onApprove={handleConsentApproved}
        onDecline={() => setConsentOpen(false)}
      />
    </div>
  );
}
