"use client";

import { useEffect, useSyncExternalStore } from "react";

/** Magenta number next to a menu entry. */
export function CountBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="bg-accent animate-pop inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[11px] leading-none font-semibold text-white tabular-nums">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> neu</span>
    </span>
  );
}

const REFRESH_MS = 60_000;

let unread: number | null = null;
let checkedAt = 0;
const listeners = new Set<() => void>();

/** An open chat knows the number first and passes it on. */
export function setUnreadChats(count: number) {
  checkedAt = Date.now();
  if (count === unread) return;
  unread = count;
  listeners.forEach((l) => l());
}

async function refresh() {
  if (document.visibilityState !== "visible" || Date.now() - checkedAt < REFRESH_MS - 5_000) return;
  checkedAt = Date.now(); // sidebar and tab bar both ask
  const res = await fetch("/chat/unread").catch(() => null);
  if (res?.ok && !res.redirected) setUnreadChats(((await res.json()) as { unread: number }).unread);
}

/** Unread chat messages, looked up once a minute while the portal is visible. */
export function ChatBadge({ initial }: { initial: number }) {
  const count = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => unread ?? initial,
    () => initial,
  );
  useEffect(() => {
    checkedAt ||= Date.now();
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return <CountBadge count={count} />;
}
