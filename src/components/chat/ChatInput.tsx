import { useRef, useEffect, type KeyboardEvent } from "react";
import { Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  isGenerating: boolean;
  disabled?: boolean;
  maxChars?: number;
}

export function ChatInput({
  value,
  onChange,
  onSend,
  onStop,
  isGenerating,
  disabled = false,
  maxChars = 8000,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating && value.trim()) {
        onSend();
      }
    }
  };

  const trimmedLength = value.trim().length;
  const isTooLong = trimmedLength > maxChars;

  return (
    <div className="border-t bg-[hsl(var(--card))]/90 px-3 py-3 backdrop-blur sm:px-4">
      <div className="mx-auto max-w-3xl">
        <div className="relative flex items-end gap-2 rounded-2xl border bg-[hsl(var(--background))] p-2 shadow-sm focus-within:ring-2 focus-within:ring-[hsl(var(--ring))]">
          <Textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message Agricom AI... (Enter to send, Shift+Enter for new line)"
            rows={1}
            disabled={disabled}
            className="max-h-44 min-h-[40px] resize-none border-0 bg-transparent px-2 py-2 shadow-none focus-visible:ring-0"
          />
          {isGenerating ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={onStop}
              className="mb-0.5 shrink-0 gap-1.5 rounded-xl"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="icon"
              onClick={onSend}
              disabled={disabled || trimmedLength === 0 || isTooLong}
              className="mb-0.5 shrink-0 rounded-xl"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </Button>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-[hsl(var(--muted-foreground))]">
          <span>Enter sends · Shift+Enter adds a line</span>
          <span className={isTooLong ? "font-medium text-red-500" : undefined}>
            {trimmedLength} / {maxChars}
          </span>
        </div>
      </div>
    </div>
  );
}
