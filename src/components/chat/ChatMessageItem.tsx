import { useState } from "react";
import { Bot, Check, Copy, RefreshCw, User, AlertTriangle } from "lucide-react";
import { MarkdownContent } from "@/components/chat/MarkdownContent";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/chat";

interface ChatMessageItemProps {
  message: ChatMessage;
  isLatestAssistant: boolean;
  isGenerating: boolean;
  onRegenerate?: () => void;
}

export function ChatMessageItem({
  message,
  isLatestAssistant,
  isGenerating,
  onRegenerate,
}: ChatMessageItemProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";

  const handleCopy = async () => {
    if (!message.content) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end gap-3">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[hsl(var(--primary))] px-4 py-2.5 text-sm leading-relaxed text-[hsl(var(--primary-foreground))] shadow-xs sm:max-w-[75%]">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-[hsl(var(--secondary))]">
          <User className="h-4 w-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-start gap-3">
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border",
          message.isError
            ? "border-red-500/40 bg-red-500/10 text-red-500"
            : "bg-[hsl(var(--secondary))] text-[hsl(var(--primary))]"
        )}
      >
        {message.isError ? <AlertTriangle className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div
          className={cn(
            "rounded-2xl rounded-tl-sm border px-4 py-3 shadow-xs",
            message.isError
              ? "border-red-500/35 bg-red-500/5 text-red-700 dark:text-red-300"
              : "bg-[hsl(var(--card))]"
          )}
        >
          {message.content ? (
            <MarkdownContent content={message.content} />
          ) : message.isStreaming ? (
            <div className="flex items-center gap-1.5 py-1 text-xs text-[hsl(var(--muted-foreground))]">
              <span className="h-2 w-2 animate-bounce rounded-full bg-current [animation-delay:-0.3s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-current [animation-delay:-0.15s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-current" />
              <span className="ml-1.5">Gemini is thinking...</span>
            </div>
          ) : null}

          {message.isStreaming && message.content && (
            <span className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded-xs bg-[hsl(var(--primary))] align-middle" />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[hsl(var(--muted-foreground))]">
          <div className="flex items-center gap-2">
            {message.content && !message.isStreaming && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition hover:bg-[hsl(var(--accent))] hover:text-[hsl(var(--foreground))] cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}

            {isLatestAssistant && !isGenerating && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition hover:bg-[hsl(var(--accent))] hover:text-[hsl(var(--foreground))] cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Regenerate</span>
              </button>
            )}
          </div>

          {!message.isStreaming &&
            (message.provider || message.model || message.usage || message.latencyMs !== undefined) && (
              <div className="flex items-center gap-2 font-mono">
                {message.provider && <span>[{message.provider}]</span>}
                {message.model && <span>{message.model}</span>}
                {message.fallbackUsed && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-600 dark:text-amber-300">
                    fallback{message.fallbackFrom ? ` from ${message.fallbackFrom}` : ""}
                  </span>
                )}
                {message.usage && <span>{message.usage.total_tokens} tok</span>}
                {message.latencyMs !== undefined && <span>{Math.round(message.latencyMs)}ms</span>}
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
