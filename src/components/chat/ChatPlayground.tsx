import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, AlertCircle, X } from "lucide-react";
import { ChatInput } from "@/components/chat/ChatInput";
import { ChatMessageItem } from "@/components/chat/ChatMessageItem";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { ChatTopBar } from "@/components/chat/ChatTopBar";
import {
  AiApiError,
  executeErpTool,
  fetchServiceStatus,
  fetchToolsHealth,
  sendChatMessage,
  streamChatMessage,
  switchActiveProvider,
} from "@/lib/aiClient";
import type {
  AiConnectionConfig,
  AiServiceStatus,
  ChatMessage,
  ChatSession,
  ToolGatewayStatus,
} from "@/types/chat";

const STARTER_PROMPTS = [
  "Summarize how FOB, CFR, and CIF differ for agricultural exports.",
  "Draft a polite export quotation follow-up message for a rice buyer.",
  "Write a Python example that validates 3-decimal tonnage totals.",
  "Explain container stuffing vs packing list gross/net weights.",
];

function createEmptySession(): ChatSession {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: "New Chat",
    conversationId: null,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

function deriveTitle(text: string): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  return singleLine.length > 36 ? `${singleLine.slice(0, 36)}...` : singleLine || "New Chat";
}

export function ChatPlayground() {
  const [sessions, setSessions] = useState<ChatSession[]>(() => [createEmptySession()]);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => sessions[0].id);
  const [input, setInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isDark, setIsDark] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true
      : true
  );

  const [config, setConfig] = useState<AiConnectionConfig>({
    baseUrl: import.meta.env.VITE_AI_BASE_URL || "/ai-proxy",
    apiKey: import.meta.env.VITE_AI_API_KEY || "dev-ai-api-key-change-me",
    streamingEnabled: true,
    erpDataEnabled: false,
  });

  const [toolGatewayStatus, setToolGatewayStatus] = useState<ToolGatewayStatus | null>(null);

  const [serviceStatus, setServiceStatus] = useState<AiServiceStatus>({
    connectivity: "checking",
    providerName: "gemini",
    modelName: "Gemini",
    geminiStatus: "unknown",
    fallbackEnabled: true,
    fallbackStatus: "Ready",
    lastLatencyMs: null,
    availableProviders: [],
    version: null,
    detail: null,
    lastCheckedAt: null,
  });

  const abortRef = useRef<AbortController | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId]
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const refreshHealth = useCallback(async () => {
    setServiceStatus((prev) => ({ ...prev, connectivity: "checking" }));
    const [nextStatus, nextTools] = await Promise.all([
      fetchServiceStatus(config),
      fetchToolsHealth(config),
    ]);
    setServiceStatus(nextStatus);
    setToolGatewayStatus(nextTools);
  }, [config]);

  useEffect(() => {
    void refreshHealth();
    const timer = window.setInterval(() => {
      void refreshHealth();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [refreshHealth]);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeSession?.messages]);

  const updateSession = useCallback(
    (sessionId: string, updater: (session: ChatSession) => ChatSession) => {
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updater(s) : s)));
    },
    []
  );

  const handleStopGenerating = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
    setSessions((prev) =>
      prev.map((s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.isStreaming
            ? {
                ...m,
                isStreaming: false,
                content: m.content || "_Generation stopped by user._",
              }
            : m
        ),
      }))
    );
  }, []);

  const executePrompt = useCallback(
    async (
      promptText: string,
      options: { sessionId: string; conversationId: string | null; appendUserMessage: boolean }
    ) => {
      const cleaned = promptText.trim();
      if (!cleaned || isGenerating) return;

      setErrorBanner(null);
      setIsGenerating(true);

      const controller = new AbortController();
      abortRef.current = controller;

      const userMsgId = crypto.randomUUID();
      const assistantMsgId = crypto.randomUUID();
      const nowIso = new Date().toISOString();

      updateSession(options.sessionId, (session) => {
        const nextMessages = [...session.messages];
        if (options.appendUserMessage) {
          nextMessages.push({
            id: userMsgId,
            role: "user",
            content: cleaned,
            createdAt: nowIso,
          });
        }
        nextMessages.push({
          id: assistantMsgId,
          role: "assistant",
          content: "",
          createdAt: nowIso,
          isStreaming: true,
        });
        return {
          ...session,
          title:
            session.messages.length === 0 && options.appendUserMessage
              ? deriveTitle(cleaned)
              : session.title,
          messages: nextMessages,
          updatedAt: nowIso,
        };
      });

      try {
        if (config.erpDataEnabled && cleaned.startsWith("/tool ")) {
          const rest = cleaned.slice(6).trim();
          const spaceIdx = rest.indexOf(" ");
          const toolName = spaceIdx === -1 ? rest : rest.slice(0, spaceIdx).trim();
          const rawJson = spaceIdx === -1 ? "{}" : rest.slice(spaceIdx + 1).trim();
          const parsedArgs = rawJson ? (JSON.parse(rawJson) as Record<string, unknown>) : {};
          const toolResult = await executeErpTool(
            config,
            toolName,
            parsedArgs,
            controller.signal
          );
          const formatted = `**ERP Tool:** \`${toolName}\`\n\n\`\`\`json\n${JSON.stringify(
            toolResult,
            null,
            2
          )}\n\`\`\``;
          updateSession(options.sessionId, (session) => ({
            ...session,
            updatedAt: new Date().toISOString(),
            messages: session.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: formatted,
                    model: "erp-tool-gateway",
                    isStreaming: false,
                  }
                : m
            ),
          }));
        } else if (config.streamingEnabled) {
          await streamChatMessage(
            config,
            { message: cleaned, conversationId: options.conversationId },
            {
              onStart: ({ conversationId, provider, model, fallbackUsed, fallbackFrom }) => {
                setServiceStatus((prev) => ({
                  ...prev,
                  providerName: provider || prev.providerName,
                  modelName: model || prev.modelName,
                  fallbackStatus: fallbackUsed
                    ? `Triggered (${fallbackFrom || "primary"} -> ${provider || "fallback"})`
                    : prev.fallbackEnabled
                      ? prev.fallbackStatus.startsWith("Triggered")
                        ? "Ready"
                        : prev.fallbackStatus
                      : "Disabled",
                }));
                updateSession(options.sessionId, (session) => ({
                  ...session,
                  conversationId: conversationId || session.conversationId,
                  messages: session.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          provider: provider || m.provider,
                          model: model || m.model,
                          fallbackUsed,
                          fallbackFrom,
                        }
                      : m
                  ),
                }));
              },
              onDelta: (deltaText) => {
                updateSession(options.sessionId, (session) => ({
                  ...session,
                  messages: session.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, content: `${m.content}${deltaText}` } : m
                  ),
                }));
              },
              onDone: (donePayload) => {
                setServiceStatus((prev) => ({
                  ...prev,
                  providerName: donePayload.provider || prev.providerName,
                  modelName: donePayload.model || prev.modelName,
                  lastLatencyMs: donePayload.latency_ms,
                  fallbackStatus: donePayload.fallback_used
                    ? `Triggered (${donePayload.fallback_from || "primary"} -> ${donePayload.provider || "fallback"})`
                    : prev.fallbackEnabled
                      ? "Ready"
                      : "Disabled",
                }));
                updateSession(options.sessionId, (session) => ({
                  ...session,
                  conversationId: donePayload.conversation_id || session.conversationId,
                  updatedAt: new Date().toISOString(),
                  messages: session.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: donePayload.response || m.content,
                          provider: donePayload.provider || m.provider,
                          model: donePayload.model,
                          fallbackUsed: donePayload.fallback_used,
                          fallbackFrom: donePayload.fallback_from,
                          usage: donePayload.usage ?? null,
                          latencyMs: donePayload.latency_ms,
                          isStreaming: false,
                        }
                      : m
                  ),
                }));
              },
            },
            controller.signal
          );
        } else {
          const result = await sendChatMessage(
            config,
            { message: cleaned, conversationId: options.conversationId },
            controller.signal
          );
          setServiceStatus((prev) => ({
            ...prev,
            providerName: result.provider || prev.providerName,
            modelName: result.model || prev.modelName,
            lastLatencyMs: result.latency_ms,
            fallbackStatus: result.fallback_used
              ? `Triggered (${result.fallback_from || "primary"} -> ${result.provider || "fallback"})`
              : prev.fallbackEnabled
                ? "Ready"
                : "Disabled",
          }));
          updateSession(options.sessionId, (session) => ({
            ...session,
            conversationId: result.conversation_id || session.conversationId,
            updatedAt: new Date().toISOString(),
            messages: session.messages.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: result.response,
                    provider: result.provider,
                    model: result.model,
                    fallbackUsed: result.fallback_used,
                    fallbackFrom: result.fallback_from,
                    usage: result.usage ?? null,
                    latencyMs: result.latency_ms,
                    isStreaming: false,
                  }
                : m
            ),
          }));
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message =
          err instanceof AiApiError
            ? `[${err.errorCode}] ${err.message}`
            : err instanceof Error
              ? err.message
              : "Unexpected error while calling Python AI service.";
        setErrorBanner(message);
        updateSession(options.sessionId, (session) => ({
          ...session,
          messages: session.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: message,
                  isStreaming: false,
                  isError: true,
                  errorCode: err instanceof AiApiError ? err.errorCode : "NETWORK_ERROR",
                }
              : m
          ),
        }));
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsGenerating(false);
      }
    },
    [config, isGenerating, updateSession]
  );

  const handleSend = useCallback(() => {
    if (!activeSession || !input.trim() || isGenerating) return;
    const text = input;
    setInput("");
    void executePrompt(text, {
      sessionId: activeSession.id,
      conversationId: activeSession.conversationId,
      appendUserMessage: true,
    });
  }, [activeSession, executePrompt, input, isGenerating]);

  const handleRegenerate = useCallback(() => {
    if (!activeSession || isGenerating) return;
    const lastUserIndex = [...activeSession.messages]
      .reverse()
      .findIndex((m) => m.role === "user");
    if (lastUserIndex === -1) return;

    const realUserIndex = activeSession.messages.length - 1 - lastUserIndex;
    const lastPrompt = activeSession.messages[realUserIndex].content;

    // Trim trailing assistant response before regenerating in place
    updateSession(activeSession.id, (session) => ({
      ...session,
      messages: session.messages.slice(0, realUserIndex + 1),
    }));

    void executePrompt(lastPrompt, {
      sessionId: activeSession.id,
      conversationId: activeSession.conversationId,
      appendUserMessage: false,
    });
  }, [activeSession, executePrompt, isGenerating, updateSession]);

  const handleNewChat = useCallback(() => {
    if (isGenerating) {
      handleStopGenerating();
    }
    const fresh = createEmptySession();
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setErrorBanner(null);
  }, [handleStopGenerating, isGenerating]);

  const handleDeleteSession = useCallback(
    (sessionId: string) => {
      if (sessionId === activeSessionId && isGenerating) {
        handleStopGenerating();
      }
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== sessionId);
        if (remaining.length === 0) {
          const fresh = createEmptySession();
          setActiveSessionId(fresh.id);
          return [fresh];
        }
        if (sessionId === activeSessionId) {
          setActiveSessionId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeSessionId, handleStopGenerating, isGenerating]
  );

  const handleClearConversation = useCallback(() => {
    if (!activeSession || isGenerating) return;
    setErrorBanner(null);
    updateSession(activeSession.id, (session) => ({
      ...session,
      title: "New Chat",
      conversationId: null,
      messages: [],
      updatedAt: new Date().toISOString(),
    }));
  }, [activeSession, isGenerating, updateSession]);

  const handleClearAllHistory = useCallback(() => {
    if (isGenerating) {
      handleStopGenerating();
    }
    const fresh = createEmptySession();
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
    setErrorBanner(null);
  }, [handleStopGenerating, isGenerating]);

  const lastAssistantId = useMemo(() => {
    if (!activeSession) return null;
    for (let i = activeSession.messages.length - 1; i >= 0; i -= 1) {
      if (activeSession.messages[i].role === "assistant") {
        return activeSession.messages[i].id;
      }
    }
    return null;
  }, [activeSession]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <ChatSidebar
        open={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        sessions={sessions}
        activeSessionId={activeSession.id}
        onNewChat={handleNewChat}
        onSelectSession={(id) => {
          setActiveSessionId(id);
          setErrorBanner(null);
        }}
        onDeleteSession={handleDeleteSession}
        onClearAllHistory={handleClearAllHistory}
        config={config}
        onUpdateConfig={setConfig}
        onRefreshStatus={() => void refreshHealth()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <ChatTopBar
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          serviceStatus={serviceStatus}
          toolGatewayStatus={toolGatewayStatus}
          conversationId={activeSession.conversationId}
          streamingEnabled={config.streamingEnabled}
          onToggleStreaming={() =>
            setConfig((prev) => ({ ...prev, streamingEnabled: !prev.streamingEnabled }))
          }
          erpDataEnabled={config.erpDataEnabled}
          onToggleErpData={() =>
            setConfig((prev) => ({ ...prev, erpDataEnabled: !prev.erpDataEnabled }))
          }
          onSwitchProvider={(nextProvider) => {
            void switchActiveProvider(config, nextProvider)
              .then((res) => {
                setServiceStatus((prev) => ({
                  ...prev,
                  providerName: res.active_provider,
                  modelName: res.model,
                  fallbackEnabled: res.fallback_enabled,
                }));
              })
              .catch((err) => {
                setErrorBanner(
                  err instanceof Error ? err.message : "Failed to switch active provider."
                );
              });
          }}
          onClearConversation={handleClearConversation}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          canClear={activeSession.messages.length > 0}
          isGenerating={isGenerating}
        />

        {errorBanner && (
          <div className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-700 dark:text-red-300">
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="rounded p-0.5 hover:bg-red-500/20 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-3 py-6 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-6">
            {activeSession.messages.length === 0 ? (
              <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border bg-[hsl(var(--secondary))] text-[hsl(var(--primary))] shadow-xs">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                  Agricom AI Demo Assistant
                </h1>
                <p className="mt-2 max-w-md text-sm text-[hsl(var(--muted-foreground))]">
                  Standalone React test playground wired directly to your Python FastAPI AI
                  service ({config.streamingEnabled ? "SSE streaming" : "REST"} mode).
                </p>

                <div className="mt-7 grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() =>
                        void executePrompt(prompt, {
                          sessionId: activeSession.id,
                          conversationId: activeSession.conversationId,
                          appendUserMessage: true,
                        })
                      }
                      className="rounded-xl border bg-[hsl(var(--card))] p-3 text-left text-xs leading-relaxed text-[hsl(var(--foreground))] shadow-xs transition hover:border-[hsl(var(--primary))]/50 hover:bg-[hsl(var(--accent))] cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeSession.messages.map((msg: ChatMessage) => (
                <ChatMessageItem
                  key={msg.id}
                  message={msg}
                  isLatestAssistant={msg.id === lastAssistantId}
                  isGenerating={isGenerating}
                  onRegenerate={handleRegenerate}
                />
              ))
            )}
            <div ref={bottomAnchorRef} />
          </div>
        </main>

        <ChatInput
          value={input}
          onChange={setInput}
          onSend={handleSend}
          onStop={handleStopGenerating}
          isGenerating={isGenerating}
        />
      </div>
    </div>
  );
}
