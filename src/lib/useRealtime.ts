"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEntity } from "./types";

/* --------------------------------------------------------------------------
   One EventSource per browser tab, shared by every hook.

   A browser allows only about six simultaneous HTTP/1.1 connections per
   domain, and a long-lived SSE stream holds one for as long as the page is
   open. Opening a stream per component would exhaust that budget as soon as
   the user has a couple of tabs open, so all subscribers share a single
   connection that is opened with the first of them and closed with the last.
   -------------------------------------------------------------------------- */

type Listener = { entity: ChangeEntity; onChange: () => void };

const listeners = new Set<Listener>();
const statusListeners = new Set<(connected: boolean) => void>();
let source: EventSource | null = null;
let connected = false;

function setConnected(next: boolean) {
  if (connected === next) return;
  connected = next;
  for (const listener of statusListeners) listener(next);
}

function openStream() {
  if (source || typeof window === "undefined" || typeof EventSource === "undefined") return;

  source = new EventSource("/api/stream");
  source.addEventListener("ready", () => setConnected(true));
  source.addEventListener("change", (event) => {
    const entity = (event as MessageEvent<string>).data as ChangeEntity;
    for (const listener of listeners) {
      if (listener.entity === entity) listener.onChange();
    }
  });
  source.onopen = () => setConnected(true);
  // EventSource reconnects by itself; the flag drives the UI indicator.
  source.onerror = () => setConnected(false);
}

function closeStream() {
  source?.close();
  source = null;
  setConnected(false);
}

/**
 * Refetches whenever another user (or any other process) changes `entity`, so
 * every open browser stays in sync without a manual refresh. Returns whether
 * the live connection is currently up.
 */
export function useRealtime(entity: ChangeEntity, onChange: () => void): boolean {
  const [isConnected, setIsConnected] = useState(connected);
  const callback = useRef(onChange);
  callback.current = onChange;

  useEffect(() => {
    const listener: Listener = { entity, onChange: () => callback.current() };
    listeners.add(listener);
    statusListeners.add(setIsConnected);
    openStream();
    setIsConnected(connected);

    // Safety net while the stream is down, plus a refresh when the user comes
    // back to a tab that may have been suspended.
    const fallback = setInterval(() => {
      if (!source || source.readyState !== EventSource.OPEN) callback.current();
    }, 20_000);

    const onVisible = () => {
      if (document.visibilityState === "visible") callback.current();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(fallback);
      document.removeEventListener("visibilitychange", onVisible);
      listeners.delete(listener);
      statusListeners.delete(setIsConnected);
      if (listeners.size === 0) closeStream();
    };
  }, [entity]);

  return isConnected;
}
