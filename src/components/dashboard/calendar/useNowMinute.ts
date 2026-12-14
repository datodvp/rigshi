"use client";

import { useSyncExternalStore } from "react";

function subscribeMinute(callback: () => void) {
  const id = setInterval(callback, 30_000);
  return () => clearInterval(id);
}
const minuteNow = () => Math.floor(Date.now() / 60_000);
const noMinute = () => null;

/**
 * Minutes since the epoch, updated every 30 s. Client only: null during
 * server rendering and hydration, so the markup matches.
 */
export function useNowMinute(): number | null {
  return useSyncExternalStore(subscribeMinute, minuteNow, noMinute);
}
