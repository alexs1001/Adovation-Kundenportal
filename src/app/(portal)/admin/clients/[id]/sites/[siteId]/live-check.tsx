"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { secondaryButton } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { checkItems, isConnected, type ConnectionState } from "@/lib/tracking/check-view";

const EVERY_MS = 6000;
/** Then someone has to ask again, so a forgotten tab does not keep fetching the client's page. */
const GIVE_UP_MS = 10 * 60_000;

/** Three ticks that turn green by themselves while the page is being connected. */
export function LiveCheck({
  url,
  site,
  initial,
}: {
  url: string;
  site: { kind: "landing_page" | "website"; hasKey: boolean };
  /** What the database already knows; the page itself is looked at from here. */
  initial: ConnectionState;
}) {
  const [state, setState] = useState(initial);
  const [checked, setChecked] = useState(initial.firstVisitAt !== null);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [round, setRound] = useState(0);
  const items = checkItems(state, site, formatDateTime);
  const allDone = items.every((i) => i.done);
  const running = !allDone && !paused;

  const check = useCallback(async () => {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setState((await res.json()) as ConnectionState);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setChecked(true);
  }, [url]);

  const started = useRef(0);
  useEffect(() => {
    if (!running) return;
    started.current = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const loop = async () => {
      if (document.visibilityState === "visible") await check();
      if (stopped) return;
      if (Date.now() - started.current > GIVE_UP_MS) setPaused(true);
      else timer = setTimeout(loop, EVERY_MS);
    };
    void loop();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [running, check, round]);

  return (
    <div className="space-y-5">
      <ol className="space-y-4">
        {items.map((item) => {
          const looking = !checked && item.key === "code" && !item.done;
          return (
            <li key={item.key} data-done={item.done} className="flex gap-3">
              <span
                aria-hidden
                className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${
                  item.done
                    ? "bg-ok-soft text-ok"
                    : "bg-subtle text-muted border-line-strong border border-dashed"
                }`}
              >
                {item.done && <Icon key="done" name="check" className="animate-pop size-3.5" />}
              </span>
              <div className="min-w-0">
                <p className="text-sm leading-6 font-medium">
                  {item.label}
                  <span className="sr-only">{item.done ? ": erledigt" : ": offen"}</span>
                </p>
                <p className="text-muted text-[13px] leading-5">
                  {looking ? "Die Seite wird gerade geprüft …" : item.text}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      <div aria-live="polite" className="flex flex-wrap items-center gap-3">
        {isConnected(items, site.kind) && (
          <p className="text-ok text-sm font-medium">Alles angebunden, hier ist nichts mehr zu tun.</p>
        )}
        {!allDone && (
          <button
            type="button"
            onClick={() => {
              setPaused(false);
              setRound((r) => r + 1);
            }}
            className={secondaryButton}
          >
            Jetzt prüfen
          </button>
        )}
        {!allDone && (
          <p className="text-muted text-[13px]">
            {failed
              ? "Die Prüfung hat gerade nicht geklappt. Ist die Verbindung zum Internet da?"
              : running
                ? "Prüft alle paar Sekunden von selbst."
                : "Die automatische Prüfung macht Pause."}
          </p>
        )}
      </div>
    </div>
  );
}
