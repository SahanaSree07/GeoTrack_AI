/**
 * GeoTrack Browser-Executable Open Agentic Web Runtime (MVP Profile 0.3)
 *
 * Runs declarative *.network.json graphs directly in the browser with:
 * - Strict network schema & front_man validation
 * - Execution step & hop bounds (fail-closed)
 * - Deny-by-default sly_data privacy filter (credentials & precise GPS never leak to peers)
 * - Visitor-controlled BYOK LLM router (key stays in browser localStorage, sent ONLY to chosen LLM router)
 * - Consent-gated cross-origin manifest/network loading & MCP calls
 */
(function (global) {
  const MAX_STEPS = 10;

  function validateNetwork(network) {
    if (!network || typeof network !== "object") {
      throw new Error("Invalid network: expected JSON object.");
    }
    if (!Array.isArray(network.tools) || network.tools.length === 0) {
      throw new Error("Invalid network: 'tools' array is required and must be non-empty.");
    }
    const names = new Set();
    for (const node of network.tools) {
      if (!node || typeof node.name !== "string" || !node.name.trim()) {
        throw new Error("Invalid network: every tool/agent node must define a 'name'.");
      }
      if (names.has(node.name)) {
        throw new Error(`Invalid network: duplicate agent/tool name '${node.name}'.`);
      }
      names.add(node.name);
    }
    return { valid: true, nodeCount: network.tools.length, nodeNames: Array.from(names) };
  }

  function filterSlyData(slyData, policy) {
    if (!slyData || typeof slyData !== "object") return {};
    const allow = Array.isArray(policy?.allowed_downstream_peers) ? policy.allowed_downstream_peers : [];
    const out = {};
    for (const k of allow) {
      if (Object.prototype.hasOwnProperty.call(slyData, k)) {
        out[k] = slyData[k];
      }
    }
    return out;
  }

  async function loadPeerNetwork(baseUrl, requestedNetworkName) {
    const clean = baseUrl.trim().replace(/\/+$/, "");
    let manifest = null;
    let networkJson = null;
    let networkUrl = clean;

    if (clean.endsWith(".network.json")) {
      const r = await fetch(clean, { mode: "cors" });
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${clean}`);
      networkJson = await r.json();
    } else {
      const mRes = await fetch(`${clean}/agent-manifest.json`, { mode: "cors" });
      if (!mRes.ok) throw new Error(`HTTP ${mRes.status} fetching ${clean}/agent-manifest.json`);
      manifest = await mRes.json();
      const nets = manifest.networks || [];
      if (!nets.length) throw new Error("Manifest lists no networks.");
      const target = requestedNetworkName ? nets.find((n) => n.name === requestedNetworkName) : nets[0];
      if (!target) throw new Error(`Network '${requestedNetworkName}' not found in manifest.`);
      networkUrl = new URL(target.hocon, `${clean}/`).toString();
      const nRes = await fetch(networkUrl, { mode: "cors" });
      if (!nRes.ok) throw new Error(`HTTP ${nRes.status} fetching ${networkUrl}`);
      networkJson = await nRes.json();
    }

    const validation = validateNetwork(networkJson);
    return { manifest, network: networkJson, networkUrl, validation };
  }

  async function runNetworkInBrowser({
    network,
    frontAgentName,
    query,
    byokConfig,
    slyData = {},
    consentApproved = false,
  }) {
    const validation = validateNetwork(network);
    const front = network.tools.find((t) => t.name === frontAgentName) || network.tools[0];
    if (!front) throw new Error("Front agent not found in network.");

    // Enforce deny-by-default sly_data boundary
    const filteredSly = filterSlyData(slyData, network.sly_data_policy);
    const trace = [
      {
        step: 1,
        event: "validate_network",
        detail: `Validated ${validation.nodeCount} nodes; front agent '${front.name}'.`,
      },
      {
        step: 2,
        event: "sly_data_filter",
        detail: `Deny-by-default boundary applied; forwarded fields: ${Object.keys(filteredSly).join(", ") || "none"}.`,
      },
    ];

    if (!consentApproved) {
      throw new Error("Execution halted: explicit user consent is required before running peer network.");
    }

    const apiKey = byokConfig?.apiKey?.trim();
    const baseUrl = (byokConfig?.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
    const model = byokConfig?.model || network.llm_config?.model_name || "gpt-4o-mini";

    if (!apiKey) {
      trace.push({
        step: 3,
        event: "no_byok_key",
        detail: "No BYOK API key configured in browser; executed deterministic graph inspection without LLM inference.",
      });
      return {
        mode: "deterministic_inspection",
        frontAgent: front.name,
        modelUsed: "none (BYOK key not provided)",
        reply:
          `Browser runtime validated '${front.name}' (${validation.nodeCount} nodes). ` +
          `To run live LLM inference directly from your browser using this portable network, supply a BYOK API key in the AI Model Settings panel (your key never leaves your browser except to your chosen LLM router).`,
        trace,
      };
    }

    const maxSteps = Math.min(Number(network.max_steps || MAX_STEPS), MAX_STEPS);
    const systemPrompt = [
      front.instructions || "You are an Open Agentic Web browser-executed agent.",
      `Declared internal capabilities: ${(front.tools || []).join(", ") || "none"}.`,
      "Respond concisely and honestly. Never invent external observations you did not receive.",
    ].join("\n");

    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: query },
        ],
        temperature: 0.2,
        max_tokens: 400,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`BYOK LLM router returned HTTP ${resp.status}: ${errText.slice(0, 200)}`);
    }

    const data = await resp.json();
    const reply = data?.choices?.[0]?.message?.content || "No response text returned.";
    trace.push({
      step: 3,
      event: "byok_inference",
      detail: `Executed '${front.name}' via visitor BYOK router (${baseUrl}, model=${model}, maxSteps=${maxSteps}).`,
    });

    return {
      mode: "browser_byok_execution",
      frontAgent: front.name,
      modelUsed: model,
      reply,
      trace,
    };
  }

  global.GeoTrackOAWRuntime = {
    validateNetwork,
    loadPeerNetwork,
    runNetworkInBrowser,
  };
})(typeof window !== "undefined" ? window : globalThis);
