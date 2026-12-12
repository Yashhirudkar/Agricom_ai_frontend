import { useState } from "react";
import {
  Menu,
  Sun,
  Moon,
  Eraser,
  Radio,
  Sparkles,
  Check,
  Copy,
  Database,
  Cpu,
  ShieldAlert,
  Gauge,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AiServiceStatus, ToolGatewayStatus } from "@/types/chat";

interface ChatTopBarProps {
  onToggleSidebar: () => void;
  serviceStatus: AiServiceStatus;
  toolGatewayStatus: ToolGatewayStatus | null;
  conversationId: string | null;
  streamingEnabled: boolean;
  onToggleStreaming: () => void;
  erpDataEnabled: boolean;
  onToggleErpData: () => void;
  onSwitchProvider: (provider: string) => void;
  onClearConversation: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  canClear: boolean;
  isGenerating: boolean;
}

export function ChatTopBar({
  onToggleSidebar,
  serviceStatus,
  toolGatewayStatus,
  conversationId,
  streamingEnabled,
  onToggleStreaming,
  erpDataEnabled,
  onToggleErpData,
  onSwitchProvider,
  onClearConversation,
  isDark,
  onToggleTheme,
  canClear,
  isGenerating,
}: ChatTopBarProps) {
  const [copiedId, setCopiedId] = useState(false);

  const statusBadgeVariant =
    serviceStatus.connectivity === "online"
      ? "success"
      : serviceStatus.connectivity === "degraded"
        ? "warning"
        : serviceStatus.connectivity === "checking"
          ? "secondary"
          : "destructive";

  const statusLabel =
    serviceStatus.connectivity === "online"
      ? "Online"
      : serviceStatus.connectivity === "degraded"
        ? `Degraded (${serviceStatus.geminiStatus})`
        : serviceStatus.connectivity === "checking"
          ? "Checking..."
          : "Offline";

  const isFallbackTriggered = serviceStatus.fallbackStatus.toLowerCase().includes("triggered");

  const copyConversationId = async () => {
    if (!conversationId) return;
    try {
      await navigator.clipboard.writeText(conversationId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-[hsl(var(--card))]/90 px-3 py-2.5 backdrop-blur sm:px-4">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
        >
          <Menu className="h-4 w-4" />
        </Button>

        <Badge variant={statusBadgeVariant} title={serviceStatus.detail || undefined}>
          <span
            className={`h-2 w-2 rounded-full ${
              serviceStatus.connectivity === "online"
                ? "bg-emerald-500"
                : serviceStatus.connectivity === "degraded"
                  ? "bg-amber-500"
                  : serviceStatus.connectivity === "checking"
                    ? "bg-zinc-400 animate-pulse"
                    : "bg-red-500"
            }`}
          />
          {statusLabel}
        </Badge>

        <div
          className="inline-flex items-center gap-1 rounded-full border bg-[hsl(var(--secondary))]/60 px-2.5 py-0.5 text-[11px] font-medium"
          title="Current LLM Provider"
        >
          <Cpu className="h-3 w-3 text-[hsl(var(--primary))]" />
          <span className="text-[hsl(var(--muted-foreground))]">Provider:</span>
          {serviceStatus.availableProviders.length > 0 ? (
            <select
              aria-label="Current Provider"
              value={serviceStatus.providerName}
              disabled={isGenerating}
              onChange={(e) => onSwitchProvider(e.target.value)}
              className="bg-transparent font-semibold text-[hsl(var(--foreground))] outline-none cursor-pointer"
            >
              {serviceStatus.availableProviders.map((prov) => (
                <option key={prov.name} value={prov.name}>
                  {prov.name}
                  {!prov.configured ? " (no key)" : ""}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-semibold">{serviceStatus.providerName}</span>
          )}
        </div>

        <Badge variant="outline" className="hidden sm:inline-flex" title="Current Model">
          <Sparkles className="h-3 w-3 text-[hsl(var(--primary))]" />
          <span>Model: {serviceStatus.modelName}</span>
        </Badge>

        <Badge
          variant={isFallbackTriggered ? "warning" : "secondary"}
          className="hidden md:inline-flex"
          title="Multi-LLM Fallback Status"
        >
          <ShieldAlert className="h-3 w-3" />
          <span>Fallback: {serviceStatus.fallbackStatus}</span>
        </Badge>

        <Badge variant="outline" className="hidden lg:inline-flex font-mono" title="Last Latency">
          <Gauge className="h-3 w-3 text-[hsl(var(--primary))]" />
          <span>
            {serviceStatus.lastLatencyMs !== null
              ? `${Math.round(serviceStatus.lastLatencyMs)}ms`
              : "-- ms"}
          </span>
        </Badge>

        {conversationId && (
          <button
            type="button"
            onClick={copyConversationId}
            className="hidden xl:inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--accent))] cursor-pointer"
            title={`Active conversation_id: ${conversationId}`}
          >
            <span>conv: {conversationId.slice(0, 8)}</span>
            {copiedId ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          variant={erpDataEnabled ? "default" : "outline"}
          size="sm"
          onClick={onToggleErpData}
          disabled={isGenerating}
          title={
            toolGatewayStatus
              ? `Use ERP Data (${toolGatewayStatus.totalTools} tools registered; NestJS: ${toolGatewayStatus.nestjsStatus}).`
              : "Toggle ERP Tool Gateway mode."
          }
        >
          <Database className="h-3.5 w-3.5" />
          <span className="hidden xs:inline">
            {erpDataEnabled ? "Use ERP Data: ON" : "Use ERP Data: OFF"}
          </span>
        </Button>

        <Button
          variant={streamingEnabled ? "secondary" : "outline"}
          size="sm"
          onClick={onToggleStreaming}
          disabled={isGenerating}
          title={
            streamingEnabled
              ? "Using POST /api/v1/chat/stream (SSE)"
              : "Using POST /api/v1/chat (Standard REST)"
          }
        >
          <Radio
            className={`h-3.5 w-3.5 ${streamingEnabled ? "text-emerald-500" : "text-zinc-400"}`}
          />
          <span className="hidden xs:inline">{streamingEnabled ? "SSE On" : "REST Mode"}</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={onClearConversation}
          disabled={!canClear || isGenerating}
        >
          <Eraser className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Clear Conversation</span>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleTheme}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>
    </header>
  );
}
