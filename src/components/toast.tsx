"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";

export interface Toast {
  text: string;
  error?: boolean;
  /** Usually "Rückgängig". */
  action?: { label: string; run: () => void };
}

const ToastContext = createContext<(toast: Toast | null) => void>(() => {});
export const useToast = () => useContext(ToastContext);

const VISIBLE_MS = 6000;
/** With an action people need time to read and reach it. */
const VISIBLE_WITH_ACTION_MS = 8000;

/** One short confirmation at a time, above the tab bar on phones, bottom center elsewhere. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { id: number }) | null>(null);
  const [leaving, setLeaving] = useState(false);
  const count = useRef(0);

  const show = useCallback((next: Toast | null) => {
    if (next) {
      setLeaving(false);
      setToast({ ...next, id: ++count.current });
    } else setLeaving(true);
  }, []);

  const hold = useRef(false);
  useEffect(() => {
    if (!toast) return;
    let t: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => {
      t = setTimeout(() => (hold.current ? wait(1000) : setLeaving(true)), ms);
    };
    wait(toast.action ? VISIBLE_WITH_ACTION_MS : VISIBLE_MS);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <ToastContext value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 lg:bottom-6 lg:left-(--sidebar)">
        {toast && (
          <div
            key={toast.id}
            role={toast.error ? "alert" : "status"}
            onPointerEnter={() => (hold.current = true)}
            onPointerLeave={() => (hold.current = false)}
            onFocus={() => (hold.current = true)}
            onBlur={() => (hold.current = false)}
            onTransitionEnd={() => leaving && setToast(null)}
            className={`bg-panel shadow-pop pointer-events-auto flex max-w-md min-w-0 items-center gap-3 rounded-xl py-2.5 pr-4 pl-3 text-sm text-white transition duration-200 ease-out starting:translate-y-3 starting:scale-[0.97] starting:opacity-0 ${
              leaving ? "translate-y-2 opacity-0" : ""
            }`}
          >
            <span
              aria-hidden
              className={`animate-pop flex size-5 shrink-0 items-center justify-center rounded-full ${
                toast.error ? "bg-[#ff7f7a] text-[#351717]" : "bg-[#4fd097] text-[#12291e]"
              }`}
            >
              <Icon name={toast.error ? "close" : "check"} className="size-3.5" />
            </span>
            <span className="min-w-0 break-words">{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  setLeaving(true);
                  toast.action!.run();
                }}
                className="-my-1 -mr-2 shrink-0 rounded-md px-2 py-1 font-medium text-[#ff8cc6] transition-colors hover:bg-white/10"
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  );
}
