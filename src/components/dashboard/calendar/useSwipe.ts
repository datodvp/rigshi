"use client";

import { useRef } from "react";

/** Minimum horizontal travel (px) for a swipe. */
const MIN_DX = 60;

/**
 * Horizontal swipe on touch screens: returns handlers to spread on an element.
 * Fires `onSwipe(1)` for a swipe to the left (next) and `onSwipe(-1)` for a
 * swipe to the right (previous). Mostly-vertical movement (scrolling) is
 * ignored, and so are mouse pointers (desktop has buttons).
 */
export function useSwipe(onSwipe: (direction: -1 | 1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      start.current = null;
      const t = e.changedTouches[0];
      if (!s || !t) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      onSwipe(dx < 0 ? 1 : -1);
    },
  };
}
