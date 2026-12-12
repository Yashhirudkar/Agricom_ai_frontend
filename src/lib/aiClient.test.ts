import { describe, expect, it } from "vitest";
import { normalizeBaseUrl, parseSseBlock } from "@/lib/aiClient";

describe("aiClient utilities", () => {
  it("normalizes base URL trailing slashes", () => {
    expect(normalizeBaseUrl("http://127.0.0.1:8000///")).toBe("http://127.0.0.1:8000");
    expect(normalizeBaseUrl("/ai-proxy/")).toBe("/ai-proxy");
  });

  it("parses SSE delta and done events cleanly", () => {
    const delta = parseSseBlock('event: delta\ndata: {"text": "Hello ", "index": 0}');
    expect(delta).toEqual({
      event: "delta",
      data: { text: "Hello ", index: 0 },
    });

    const done = parseSseBlock(
      'event: done\r\ndata: {"response":"Hello world","conversation_id":"c-1","provider":"groq","model":"llama-3.3-70b-versatile","fallback_used":true,"fallback_from":"gemini","latency_ms":120.5}'
    );
    expect(done?.event).toBe("done");
    expect(done?.data.response).toBe("Hello world");
    expect(done?.data.conversation_id).toBe("c-1");
    expect(done?.data.provider).toBe("groq");
    expect(done?.data.fallback_used).toBe(true);
    expect(done?.data.fallback_from).toBe("gemini");
  });

  it("ignores empty or comment-only SSE blocks", () => {
    expect(parseSseBlock("")).toBeNull();
    expect(parseSseBlock(": keep-alive")).toBeNull();
  });
});
