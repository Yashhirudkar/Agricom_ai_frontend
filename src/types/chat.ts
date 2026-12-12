export type ChatRole = "user" | "assistant";

export interface TokenUsage {
  prompt_tokens: number;
  response_tokens: number;
  total_tokens: number;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  provider?: string;
  model?: string;
  fallbackUsed?: boolean;
  fallbackFrom?: string | null;
  usage?: TokenUsage | null;
  latencyMs?: number;
  isStreaming?: boolean;
  isError?: boolean;
  errorCode?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  conversationId: string | null;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface AiConnectionConfig {
  baseUrl: string;
  apiKey: string;
  streamingEnabled: boolean;
  erpDataEnabled: boolean;
}

export interface ToolGatewayStatus {
  status: string;
  totalTools: number;
  nestjsStatus: string;
}

export interface LlmProviderSummary {
  name: string;
  displayName: string;
  configured: boolean;
  active: boolean;
  defaultModel: string;
  healthStatus: string;
}

export type ServiceConnectivity = "checking" | "online" | "offline" | "degraded";

export interface AiServiceStatus {
  connectivity: ServiceConnectivity;
  providerName: string;
  modelName: string;
  geminiStatus: string;
  fallbackEnabled: boolean;
  fallbackStatus: string;
  lastLatencyMs: number | null;
  availableProviders: LlmProviderSummary[];
  version: string | null;
  detail: string | null;
  lastCheckedAt: string | null;
}

export interface FastApiChatResponse {
  response: string;
  conversation_id: string;
  model: string;
  provider?: string;
  fallback_used?: boolean;
  fallback_from?: string | null;
  attempts?: number;
  usage?: TokenUsage | null;
  latency_ms: number;
}

export interface FastApiErrorPayload {
  success?: boolean;
  error_code?: string;
  message?: string;
  request_id?: string | null;
  details?: Array<{ field?: string | null; message: string; code?: string | null }>;
}
