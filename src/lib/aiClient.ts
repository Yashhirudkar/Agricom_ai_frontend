import type {
  AiConnectionConfig,
  AiServiceStatus,
  FastApiChatResponse,
  FastApiErrorPayload,
  LlmProviderSummary,
  TokenUsage,
  ToolGatewayStatus,
} from "@/types/chat";

export class AiApiError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    options: {
      statusCode?: number;
      errorCode?: string;
      retryAfterSeconds?: number;
    } = {}
  ) {
    super(message);
    this.name = "AiApiError";
    this.statusCode = options.statusCode ?? 500;
    this.errorCode = options.errorCode ?? "UNKNOWN_ERROR";
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export interface ParsedSseEvent {
  event: string;
  data: Record<string, unknown>;
}

export function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  return trimmed.replace(/\/+$/, "") || "/ai-proxy";
}

export function parseSseBlock(block: string): ParsedSseEvent | null {
  const trimmed = block.trim();
  if (!trimmed) return null;

  let eventName = "message";
  const dataLines: string[] = [];

  for (const line of trimmed.split(/\r?\n/)) {
    if (line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      eventName = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trim());
    }
  }

  if (dataLines.length === 0) return null;
  const rawJson = dataLines.join("\n");
  try {
    const data = JSON.parse(rawJson) as Record<string, unknown>;
    return { event: eventName, data };
  } catch {
    return { event: eventName, data: { raw: rawJson } };
  }
}

async function extractFastApiError(response: Response): Promise<AiApiError> {
  const retryHeader = response.headers.get("Retry-After");
  const retryAfterSeconds = retryHeader ? Number(retryHeader) : undefined;

  try {
    const payload = (await response.json()) as FastApiErrorPayload;
    const detailSuffix = payload.details?.length
      ? ` (${payload.details.map((d) => d.message).join("; ")})`
      : "";
    return new AiApiError(`${payload.message || response.statusText}${detailSuffix}`, {
      statusCode: response.status,
      errorCode: payload.error_code || `HTTP_${response.status}`,
      retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
    });
  } catch {
    return new AiApiError(response.statusText || `Request failed with HTTP ${response.status}`, {
      statusCode: response.status,
      errorCode: `HTTP_${response.status}`,
      retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
    });
  }
}

function buildHeaders(config: AiConnectionConfig): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (config.apiKey.trim()) {
    headers["X-API-Key"] = config.apiKey.trim();
  }
  return headers;
}

export async function fetchServiceStatus(
  config: AiConnectionConfig,
  signal?: AbortSignal
): Promise<AiServiceStatus> {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const nowIso = new Date().toISOString();

  try {
    const [healthResp, versionResp, providersResp] = await Promise.all([
      fetch(`${baseUrl}/health?check_gemini=true`, { signal }),
      fetch(`${baseUrl}/version`, { signal }),
      fetch(`${baseUrl}/api/v1/llm/providers`, {
        headers: buildHeaders(config),
        signal,
      }).catch(() => null),
    ]);

    if (!healthResp.ok) {
      return {
        connectivity: "offline",
        providerName: "gemini",
        modelName: "Unavailable",
        geminiStatus: "down",
        fallbackEnabled: true,
        fallbackStatus: "Unavailable",
        lastLatencyMs: null,
        availableProviders: [],
        version: null,
        detail: `Health probe returned HTTP ${healthResp.status}`,
        lastCheckedAt: nowIso,
      };
    }

    const healthJson = (await healthResp.json()) as {
      status?: string;
      gemini?: {
        status?: string;
        latency_ms?: number | null;
        detail?: string;
        metadata?: { model?: string };
      } | null;
    };

    let providerName = "gemini";
    let modelName = "Gemini";
    let version: string | null = null;
    let fallbackEnabled = true;
    let availableProviders: LlmProviderSummary[] = [];

    if (versionResp.ok) {
      const versionJson = (await versionResp.json()) as {
        version?: string;
        config?: {
          gemini_default_model?: string;
          default_provider?: string;
          fallback_enabled?: boolean;
        };
      };
      version = versionJson.version ?? null;
      providerName = versionJson.config?.default_provider || providerName;
      fallbackEnabled = versionJson.config?.fallback_enabled ?? true;
      modelName =
        versionJson.config?.gemini_default_model ||
        healthJson.gemini?.metadata?.model?.replace(/^models\//, "") ||
        "Gemini";
    }

    if (providersResp && providersResp.ok) {
      const pJson = (await providersResp.json()) as {
        active_provider?: string;
        fallback_enabled?: boolean;
        providers?: Array<{
          name: string;
          display_name: string;
          configured: boolean;
          active: boolean;
          default_model: string;
          health_status?: string;
        }>;
      };
      providerName = pJson.active_provider || providerName;
      fallbackEnabled = pJson.fallback_enabled ?? fallbackEnabled;
      availableProviders = (pJson.providers || []).map((p) => ({
        name: p.name,
        displayName: p.display_name,
        configured: p.configured,
        active: p.active,
        defaultModel: p.default_model,
        healthStatus: p.health_status || "unknown",
      }));
      const activeEntry = availableProviders.find((p) => p.active);
      if (activeEntry?.defaultModel) {
        modelName = activeEntry.defaultModel;
      }
    }

    const geminiState = healthJson.gemini?.status || "unknown";
    const configuredFallbacks = availableProviders.filter(
      (p) => p.configured && p.name !== providerName
    ).length;
    const connectivity =
      geminiState === "up" || availableProviders.some((p) => p.configured)
        ? "online"
        : geminiState === "down" || geminiState === "disabled"
          ? "degraded"
          : "online";

    return {
      connectivity,
      providerName,
      modelName,
      geminiStatus: geminiState,
      fallbackEnabled,
      fallbackStatus: fallbackEnabled
        ? `Ready (${configuredFallbacks} standby)`
        : "Disabled",
      lastLatencyMs:
        typeof healthJson.gemini?.latency_ms === "number"
          ? healthJson.gemini.latency_ms
          : null,
      availableProviders,
      version,
      detail: healthJson.gemini?.detail ?? null,
      lastCheckedAt: nowIso,
    };
  } catch (err) {
    return {
      connectivity: "offline",
      providerName: "gemini",
      modelName: "Offline",
      geminiStatus: "down",
      fallbackEnabled: false,
      fallbackStatus: "Offline",
      lastLatencyMs: null,
      availableProviders: [],
      version: null,
      detail: err instanceof Error ? err.message : "Failed to reach FastAPI service",
      lastCheckedAt: nowIso,
    };
  }
}

export async function switchActiveProvider(
  config: AiConnectionConfig,
  provider: string,
  model?: string,
  signal?: AbortSignal
): Promise<{ active_provider: string; model: string; fallback_enabled: boolean }> {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const resp = await fetch(`${baseUrl}/api/v1/llm/provider`, {
    method: "POST",
    headers: buildHeaders(config),
    body: JSON.stringify({ provider, ...(model ? { model } : {}) }),
    signal,
  });
  if (!resp.ok) {
    throw await extractFastApiError(resp);
  }
  return (await resp.json()) as {
    active_provider: string;
    model: string;
    fallback_enabled: boolean;
  };
}

export async function sendChatMessage(
  config: AiConnectionConfig,
  payload: { message: string; conversationId: string | null },
  signal?: AbortSignal
): Promise<FastApiChatResponse> {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const response = await fetch(`${baseUrl}/api/v1/chat`, {
    method: "POST",
    headers: buildHeaders(config),
    body: JSON.stringify({
      message: payload.message,
      ...(payload.conversationId ? { conversation_id: payload.conversationId } : {}),
    }),
    signal,
  });

  if (!response.ok) {
    throw await extractFastApiError(response);
  }

  return (await response.json()) as FastApiChatResponse;
}

export interface StreamHandlers {
  onStart?: (data: {
    conversationId: string;
    provider?: string;
    model: string;
    fallbackUsed?: boolean;
    fallbackFrom?: string | null;
  }) => void;
  onDelta?: (deltaText: string) => void;
  onDone?: (data: FastApiChatResponse) => void;
}

export async function streamChatMessage(
  config: AiConnectionConfig,
  payload: { message: string; conversationId: string | null },
  handlers: StreamHandlers,
  signal?: AbortSignal
): Promise<void> {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const response = await fetch(`${baseUrl}/api/v1/chat/stream`, {
    method: "POST",
    headers: {
      ...buildHeaders(config),
      Accept: "text/event-stream",
    },
    body: JSON.stringify({
      message: payload.message,
      ...(payload.conversationId ? { conversation_id: payload.conversationId } : {}),
    }),
    signal,
  });

  if (!response.ok) {
    throw await extractFastApiError(response);
  }

  if (!response.body) {
    throw new AiApiError("Streaming response body missing from server.", {
      statusCode: 502,
      errorCode: "EMPTY_STREAM_BODY",
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const processEvents = (flushRemaining: boolean) => {
    const blocks = buffer.split(/\r?\n\r?\n/);
    if (!flushRemaining) {
      buffer = blocks.pop() ?? "";
    } else {
      buffer = "";
    }

    for (const block of blocks) {
      const parsed = parseSseBlock(block);
      if (!parsed) continue;

      if (parsed.event === "start") {
        handlers.onStart?.({
          conversationId: String(parsed.data.conversation_id || ""),
          provider: parsed.data.provider ? String(parsed.data.provider) : undefined,
          model: String(parsed.data.model || ""),
          fallbackUsed: Boolean(parsed.data.fallback_used),
          fallbackFrom:
            parsed.data.fallback_from !== undefined && parsed.data.fallback_from !== null
              ? String(parsed.data.fallback_from)
              : null,
        });
      } else if (parsed.event === "delta") {
        handlers.onDelta?.(String(parsed.data.text || ""));
      } else if (parsed.event === "done") {
        handlers.onDone?.({
          response: String(parsed.data.response || ""),
          conversation_id: String(parsed.data.conversation_id || ""),
          model: String(parsed.data.model || ""),
          provider: parsed.data.provider ? String(parsed.data.provider) : "gemini",
          fallback_used: Boolean(parsed.data.fallback_used),
          fallback_from:
            parsed.data.fallback_from !== undefined && parsed.data.fallback_from !== null
              ? String(parsed.data.fallback_from)
              : null,
          usage: (parsed.data.usage as TokenUsage | null | undefined) ?? null,
          latency_ms: Number(parsed.data.latency_ms || 0),
        });
      } else if (parsed.event === "error") {
        throw new AiApiError(String(parsed.data.message || "Streaming error from Gemini"), {
          statusCode: 502,
          errorCode: String(parsed.data.error_code || "STREAM_ERROR"),
        });
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      processEvents(true);
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    processEvents(false);
  }
}

export async function fetchToolsHealth(
  config: AiConnectionConfig,
  signal?: AbortSignal
): Promise<ToolGatewayStatus | null> {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  try {
    const resp = await fetch(`${baseUrl}/api/v1/tools/health`, {
      headers: buildHeaders(config),
      signal,
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      status?: string;
      total_tools?: number;
      nestjs?: { status?: string };
    };
    return {
      status: json.status || "unknown",
      totalTools: Number(json.total_tools || 0),
      nestjsStatus: json.nestjs?.status || "unknown",
    };
  } catch {
    return null;
  }
}

export async function executeErpTool(
  config: AiConnectionConfig,
  toolName: string,
  args: Record<string, unknown>,
  signal?: AbortSignal
): Promise<Record<string, unknown>> {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const resp = await fetch(
    `${baseUrl}/api/v1/tools/${encodeURIComponent(toolName)}/execute`,
    {
      method: "POST",
      headers: buildHeaders(config),
      body: JSON.stringify({ arguments: args }),
      signal,
    }
  );
  if (!resp.ok) {
    throw await extractFastApiError(resp);
  }
  return (await resp.json()) as Record<string, unknown>;
}
