import test from "node:test";
import assert from "node:assert/strict";
import {
  canTransitionLiveStatus,
  isLiveSessionStatus,
  isPublicLiveEventType,
  normalizeSessionTitle,
  sanitizeLiveStreamUrl,
} from "../lib/live-commerce.ts";

test("live-commerce: valida transições de status e bloqueia reabertura de sessão encerrada", () => {
  assert.equal(canTransitionLiveStatus("draft", "live"), true);
  assert.equal(canTransitionLiveStatus("live", "paused"), true);
  assert.equal(canTransitionLiveStatus("paused", "live"), true);
  assert.equal(canTransitionLiveStatus("live", "ended"), true);
  assert.equal(canTransitionLiveStatus("ended", "live"), false);
  assert.equal(canTransitionLiveStatus("ended", "paused"), false);
  assert.equal(canTransitionLiveStatus("draft", "paused"), false);
});

test("live-commerce: aceita apenas status e eventos públicos conhecidos", () => {
  assert.equal(isLiveSessionStatus("draft"), true);
  assert.equal(isLiveSessionStatus("live"), true);
  assert.equal(isLiveSessionStatus("paused"), true);
  assert.equal(isLiveSessionStatus("ended"), true);
  assert.equal(isLiveSessionStatus("deleted"), false);

  assert.equal(isPublicLiveEventType("visit"), true);
  assert.equal(isPublicLiveEventType("click"), true);
  assert.equal(isPublicLiveEventType("order"), false);
  assert.equal(isPublicLiveEventType("admin"), false);
});

test("live-commerce: endurece streamUrl (HTTPS externo sem credenciais nem hosts privados)", () => {
  assert.equal(sanitizeLiveStreamUrl(null), null);
  assert.equal(sanitizeLiveStreamUrl(""), null);
  assert.equal(
    sanitizeLiveStreamUrl("https://www.youtube.com/embed/abc123"),
    "https://www.youtube.com/embed/abc123",
  );
  assert.equal(sanitizeLiveStreamUrl("http://example.com/live.m3u8"), "invalid");
  assert.equal(sanitizeLiveStreamUrl("https://user:pass@example.com/live.m3u8"), "invalid");
  assert.equal(sanitizeLiveStreamUrl("https://localhost:3000/live"), "invalid");
  assert.equal(sanitizeLiveStreamUrl("https://127.0.0.1/live"), "invalid");
  assert.equal(sanitizeLiveStreamUrl("https://192.168.1.10/live"), "invalid");
  assert.equal(sanitizeLiveStreamUrl("https://10.0.0.1/live"), "invalid");
});

test("live-commerce: normaliza título da sessão", () => {
  assert.equal(normalizeSessionTitle("  Live   Padaria  "), "Live Padaria");
  assert.equal(normalizeSessionTitle("a"), null);
  assert.equal(normalizeSessionTitle("x".repeat(141)), null);
});
