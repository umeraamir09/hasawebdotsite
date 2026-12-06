"use client";

import { sanitizeAnalyticsUrl } from "@hasaweb/analytics";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  analyticsOptOut,
  bindAnalytics,
  clearAnalyticsQueue,
  rememberFirstTouch,
  setAnalyticsOptOut,
  track,
} from "../lib/analytics-client";
import "./analytics.css";

type Status = "unknown" | "disabled" | "dnt" | "opt-out" | "active";
type AnalyticsConfig = { key: string; apiHost: string; uiHost: string };

let status: Status = "unknown";
let config: AnalyticsConfig | null = null;
let client: typeof import("posthog-js").default | null = null;
let booted = false;
const listeners = new Set<() => void>();

function emit(next: Status) {
  status = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAnalyticsStatus(): Status {
  return useSyncExternalStore(
    subscribe,
    () => status,
    () => "unknown",
  );
}

function browserBlocksAnalytics(): "dnt" | "opt-out" | null {
  const dnt = navigator.doNotTrack?.toLowerCase();
  if (dnt === "1" || dnt === "yes") return "dnt";
  if (analyticsOptOut()) return "opt-out";
  return null;
}

function readConfig(body: unknown): AnalyticsConfig | null {
  if (!body || typeof body !== "object" || !("enabled" in body)) return null;
  if (body.enabled !== true) return null;
  if (!("key" in body) || typeof body.key !== "string" || !body.key)
    return null;
  if (!("apiHost" in body) || body.apiHost !== "/ingest") return null;
  if (
    !("uiHost" in body) ||
    typeof body.uiHost !== "string" ||
    !body.uiHost.startsWith("https://")
  )
    return null;
  return { key: body.key, apiHost: body.apiHost, uiHost: body.uiHost };
}

async function start(next: AnalyticsConfig) {
  const block = browserBlocksAnalytics();
  if (block) {
    clearAnalyticsQueue();
    emit(block);
    return;
  }
  if (!booted) {
    booted = true;
    try {
      client = (await import("posthog-js")).default;
      client.init(next.key, {
        api_host: new URL(next.apiHost, location.origin).href.replace(
          /\/$/,
          "",
        ),
        ui_host: next.uiHost,
        defaults: "2026-01-30",
        capture_pageview: "history_change",
        capture_pageleave: true,
        capture_exceptions: true,
        capture_performance: { web_vitals: true, network_timing: true },
        autocapture: false,
        rageclick: false,
        capture_dead_clicks: false,
        persistence: "localStorage",
        cross_subdomain_cookie: false,
        person_profiles: "identified_only",
        respect_dnt: true,
        disable_session_recording: false,
        disable_capture_url_hashes: true,
        property_denylist: ["email", "$email", "name", "$name"],
        session_recording: {
          maskAllInputs: true,
          maskTextSelector: "[data-ph-mask]",
          blockSelector: 'iframe, input[type="file"]',
          streamNetworkBody: false,
          maskCapturedNetworkRequestFn(entry) {
            entry.requestBody = null;
            entry.responseBody = null;
            delete entry.requestHeaders;
            delete entry.responseHeaders;
            entry.name = sanitizeAnalyticsUrl(entry.name);
            return entry;
          },
        },
        before_send(event) {
          if (!event?.properties) return event;
          for (const key of [
            "$current_url",
            "$referrer",
            "$pathname",
            "$initial_current_url",
            "$session_entry_url",
          ]) {
            const value = event.properties[key];
            if (typeof value === "string")
              event.properties[key] = sanitizeAnalyticsUrl(value);
          }
          return event;
        },
      });
    } catch (error) {
      booted = false;
      client = null;
      throw error;
    }
  } else {
    client?.opt_in_capturing();
  }
  const loaded = client;
  if (!loaded) return;
  bindAnalytics({
    capture(event, properties) {
      loaded.capture(event, properties);
    },
    identify(id) {
      loaded.identify(id);
    },
    setOnce(properties) {
      if (Object.keys(properties).length)
        loaded.setPersonProperties({}, properties);
    },
    reset() {
      loaded.reset();
    },
    captureException(error) {
      loaded.captureException(error);
    },
  });
  emit("active");
}

export function AnalyticsRoot() {
  const current = useAnalyticsStatus();
  useEffect(() => {
    rememberFirstTouch();
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/analytics/config", {
          cache: "no-store",
          signal: controller.signal,
        });
        const body: unknown = response.ok ? await response.json() : null;
        const next = readConfig(body);
        if (!next) {
          clearAnalyticsQueue();
          emit("disabled");
          return;
        }
        config = next;
        const block = browserBlocksAnalytics();
        if (block) {
          clearAnalyticsQueue();
          emit(block);
          return;
        }
        await start(next);
      } catch {
        if (controller.signal.aborted) return;
        clearAnalyticsQueue();
        emit("disabled");
      }
    })();
    return () => controller.abort();
  }, []);
  return current === "active" ? <FeedbackWidget /> : null;
}

export function chooseAnalytics(allow: boolean) {
  if (browserBlocksAnalytics() === "dnt") return;
  setAnalyticsOptOut(!allow);
  if (!allow) {
    client?.opt_out_capturing();
    clearAnalyticsQueue();
    emit("opt-out");
    return;
  }
  if (config) void start(config);
}

function FeedbackWidget() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <div className="analytics-feedback ph-no-capture">
      {open ? (
        <form
          className="analytics-feedback-panel"
          onSubmit={(event) => {
            event.preventDefault();
            const text = message.trim();
            if (!text) return;
            track("feedback_submitted", {
              message: text,
              path: location.pathname,
            });
            setMessage("");
            setSent(true);
          }}
        >
          <p id="analytics-feedback-label">Send feedback</p>
          <p>
            Tell us what broke or what would help. Leave out your resume and
            personal details. We read this in analytics and can&apos;t reply
            from there.
          </p>
          {sent ? (
            <p role="status">Sent. Thank you.</p>
          ) : (
            <textarea
              aria-labelledby="analytics-feedback-label"
              maxLength={1000}
              rows={4}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
          )}
          <div className="analytics-feedback-actions">
            <button type="submit" disabled={sent || !message.trim()}>
              Send
            </button>
            <a href="/privacy">Analytics choices</a>
          </div>
        </form>
      ) : null}
      <button
        type="button"
        className="analytics-feedback-toggle"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setSent(false);
        }}
      >
        Feedback
      </button>
    </div>
  );
}
