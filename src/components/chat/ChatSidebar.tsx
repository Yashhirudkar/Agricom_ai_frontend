import { useState } from "react";
import {
  MessageSquarePlus,
  MessageSquare,
  Trash2,
  Settings2,
  X,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { AiConnectionConfig, ChatSession } from "@/types/chat";

interface ChatSidebarProps {
  open: boolean;
  onCloseMobile: () => void;
  sessions: ChatSession[];
  activeSessionId: string;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onClearAllHistory: () => void;
  config: AiConnectionConfig;
  onUpdateConfig: (next: AiConnectionConfig) => void;
  onRefreshStatus: () => void;
}

export function ChatSidebar({
  open,
  onCloseMobile,
  sessions,
  activeSessionId,
  onNewChat,
  onSelectSession,
  onDeleteSession,
  onClearAllHistory,
  config,
  onUpdateConfig,
  onRefreshStatus,
}: ChatSidebarProps) {
  const [showSettings, setShowSettings] = useState(false);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r bg-[hsl(var(--card))] transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full lg:hidden"
        )}
      >
        <div className="flex items-center justify-between border-b px-4 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[hsl(var(--primary))] text-xs font-bold text-[hsl(var(--primary-foreground))]">
              A
            </span>
            <div>
              <p className="text-sm font-semibold leading-none">Agricom AI</p>
              <p className="mt-0.5 text-[11px] text-[hsl(var(--muted-foreground))]">
                Demo Chat Playground
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-3">
          <Button className="w-full justify-start gap-2" onClick={onNewChat}>
            <MessageSquarePlus className="h-4 w-4" />
            New Chat
          </Button>
        </div>

        <div className="flex items-center justify-between px-4 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
          <span>Temporary History ({sessions.length})</span>
          {sessions.length > 0 && (
            <button
              type="button"
              onClick={onClearAllHistory}
              className="text-xs font-normal normal-case text-red-500 hover:underline cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-3">
          {sessions.map((session) => {
            const isActive = session.id === activeSessionId;
            return (
              <div
                key={session.id}
                className={cn(
                  "group flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors",
                  isActive
                    ? "bg-[hsl(var(--accent))] font-medium text-[hsl(var(--accent-foreground))]"
                    : "text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--accent))]/60 hover:text-[hsl(var(--foreground))]"
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectSession(session.id);
                    onCloseMobile();
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{session.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSession(session.id)}
                  className="ml-1 rounded p-1 opacity-0 transition hover:bg-red-500/15 hover:text-red-500 group-hover:opacity-100 cursor-pointer"
                  aria-label={`Delete chat ${session.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="border-t p-3 space-y-2.5">
          <button
            type="button"
            onClick={() => setShowSettings((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--accent))] hover:text-[hsl(var(--foreground))] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Settings2 className="h-3.5 w-3.5" />
              FastAPI Connection
            </span>
            <span>{showSettings ? "Hide" : "Edit"}</span>
          </button>

          {showSettings && (
            <div className="space-y-2 rounded-lg border bg-[hsl(var(--muted))]/40 p-2.5 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[hsl(var(--muted-foreground))]">
                  Base URL
                </label>
                <Input
                  value={config.baseUrl}
                  onChange={(e) => onUpdateConfig({ ...config, baseUrl: e.target.value })}
                  placeholder="/ai-proxy or http://127.0.0.1:8000"
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[hsl(var(--muted-foreground))]">
                  X-API-Key
                </label>
                <Input
                  type="password"
                  value={config.apiKey}
                  onChange={(e) => onUpdateConfig({ ...config, apiKey: e.target.value })}
                  placeholder="Enter API key"
                  className="h-8 text-xs"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full gap-1.5"
                onClick={onRefreshStatus}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reconnect & Check Health
              </Button>
            </div>
          )}

          <p className="px-1 text-[11px] leading-relaxed text-[hsl(var(--muted-foreground))]">
            History lives in browser memory only. Refreshing clears temporary chats.
          </p>
        </div>
      </aside>
    </>
  );
}
