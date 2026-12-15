export type VoiceIntentType =
  | "destination_search"
  | "nearby_search"
  | "navigation_request"
  | "journey_query"
  | "sharing_sensitive";

export interface ParsedVoiceCommand {
  rawText: string;
  intent: VoiceIntentType;
  targetQuery: string;
  requiresConfirmation: boolean;
  language: string;
}

/**
 * Extensible NLP parser for voice search & spatial commands.
 * Classifies spoken phrases into destination search, nearby POI search,
 * navigation request, journey query, or sensitive sharing request (requiring explicit confirmation).
 */
export function parseVoiceCommand(transcript: string, language = "en-US"): ParsedVoiceCommand {
  const text = transcript.trim();
  const lower = text.toLowerCase();

  if (/\b(share|send my location|broadcast location|grant access)\b/.test(lower)) {
    return {
      rawText: text,
      intent: "sharing_sensitive",
      targetQuery: text,
      requiresConfirmation: true,
      language,
    };
  }

  if (
    /\b(last journey|previous journey|how far|estimated arrival|eta|where am i|travelled|history|compare)\b/.test(
      lower
    )
  ) {
    return {
      rawText: text,
      intent: "journey_query",
      targetQuery: text,
      requiresConfirmation: false,
      language,
    };
  }

  if (/\b(nearby|nearest|closest|around me)\b/.test(lower)) {
    const cleaned = text
      .replace(/^(show|find|locate|search for|get)\s+(me\s+)?(the\s+)?(nearby|nearest|closest)\s+/i, "")
      .trim();
    return {
      rawText: text,
      intent: "nearby_search",
      targetQuery: cleaned || text,
      requiresConfirmation: false,
      language,
    };
  }

  if (/\b(navigate|take me|directions|route to|go to|drive to)\b/.test(lower)) {
    const cleaned = text
      .replace(/^(navigate|take me|directions|route|go|drive)\s+(to\s+)?(my\s+)?/i, "")
      .trim();
    return {
      rawText: text,
      intent: "navigation_request",
      targetQuery: cleaned || text,
      requiresConfirmation: false,
      language,
    };
  }

  const cleaned = text.replace(/^(find|search|locate|show)\s+(me\s+)?/i, "").trim();
  return {
    rawText: text,
    intent: "destination_search",
    targetQuery: cleaned || text,
    requiresConfirmation: false,
    language,
  };
}
