import { useSyncExternalStore } from "react";
import type { AuthState } from "./central-auth";
let snapshot: AuthState | undefined;
let inflight: Promise<void> | undefined;
let checked = 0;
const listeners = new Set<() => void>();
let stop: (() => void) | undefined;
export function sessionDestination(state: AuthState | undefined): string {
  if (state?.stage === "enroll" || state?.stage === "challenge")
    return "/security/verify";
  if (
    state?.stage === "active" &&
    /^\/(?:admin\/(?:internal|products)|account\/verify\/(?:main_owner|co_owner|manager|staff|internal_admin|products_admin))$/.test(
      state.context?.destination ?? "",
    )
  )
    return state.context!.destination;
  return "/login";
}
let generation = 0;
let controller: AbortController | undefined;
export function refreshPublicSession(force = false): Promise<void> {
  if (inflight && !force) return inflight;
  if (!force && snapshot && Date.now() - checked < 15000)
    return Promise.resolve();
  const version = ++generation;
  if (force) {
    controller?.abort();
    snapshot = undefined;
    listeners.forEach((f) => f());
  }
  controller = new AbortController();
  inflight = fetch("/api/v1/auth/session", {
    credentials: "same-origin",
    cache: "no-store",
    signal: controller.signal,
    headers: { Accept: "application/json" },
  })
    .then(async (r) => {
      if (!r.ok) throw new Error("Session unavailable");
      const result = (await r.json()) as AuthState;
      if (version === generation) {
        snapshot = result;
        checked = Date.now();
      }
    })
    .catch(() => {
      if (version === generation) {
        snapshot = undefined;
        checked = 0;
      }
    })
    .finally(() => {
      if (version === generation) {
        inflight = undefined;
        listeners.forEach((f) => f());
      }
    });
  return inflight;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!stop) {
    const reload = () => {
      void refreshPublicSession(true);
    };
    const visible = () => {
      if (document.visibilityState === "visible") reload();
    };
    const channel =
      typeof BroadcastChannel === "undefined"
        ? undefined
        : new BroadcastChannel("blitz-session-events");
    if (channel)
      channel.onmessage = (e) => {
        if (e.data === "session-changed") reload();
      };
    window.addEventListener("blitz-session-changed", reload);
    window.addEventListener("focus", reload);
    window.addEventListener("pageshow", reload);
    document.addEventListener("visibilitychange", visible);
    const timer = window.setInterval(visible, 60000);
    stop = () => {
      window.removeEventListener("blitz-session-changed", reload);
      window.removeEventListener("focus", reload);
      window.removeEventListener("pageshow", reload);
      document.removeEventListener("visibilitychange", visible);
      window.clearInterval(timer);
      channel?.close();
      stop = undefined;
    };
  }
  void refreshPublicSession();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) stop?.();
  };
}
export function usePublicSession() {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => undefined,
  );
}
