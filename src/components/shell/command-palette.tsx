"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Modal } from "@/components/modal";
import { StatusBadge } from "@/components/status-badge";
import { toggleTheme } from "@/components/theme";
import { useStartTour } from "@/components/tour/tour";
import { Avatar, Kbd } from "@/components/ui";
import type { NavGroup } from "@/lib/nav";
import { matchesQuery, type SearchHit } from "@/lib/search";

const OPEN_EVENT = "portal:command-palette";
export const openCommandPalette = () => window.dispatchEvent(new Event(OPEN_EVENT));

interface Entry {
  id: string;
  section: string;
  title: string;
  detail?: string;
  keywords?: string;
  icon: ReactNode;
  after?: ReactNode;
  run: () => void;
}

/** Button that looks like a search field and opens the palette. */
export function SearchTrigger() {
  return (
    <button
      type="button"
      onClick={openCommandPalette}
      aria-keyshortcuts="Meta+K Control+K"
      data-tour="search"
      className="border-line-strong bg-surface text-muted shadow-control hover:border-muted/50 flex h-8 w-60 items-center gap-2 rounded-lg border pr-1.5 pl-2.5 text-[13px] transition-colors"
    >
      <Icon name="search" className="size-4" />
      <span className="flex-1 text-left">Suchen</span>
      <ShortcutKeys />
    </button>
  );
}

/** ⌘K on Apple devices, Strg K elsewhere; decided by a class before hydration would matter. */
function ShortcutKeys() {
  const [apple, setApple] = useState<boolean | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setApple(/Mac|iPhone|iPad/.test(navigator.userAgent)));
    return () => clearTimeout(t);
  }, []);
  return (
    <span className={`flex gap-0.5 transition-opacity ${apple === null ? "opacity-0" : ""}`}>
      <Kbd>{apple ? "⌘" : "Strg"}</Kbd>
      <Kbd>K</Kbd>
    </span>
  );
}

const glyph = (name: IconName) => (
  <span className="text-muted flex size-8 items-center justify-center">
    <Icon name={name} className="size-[18px]" />
  </span>
);

/**
 * Search over pages, actions and leads, opened with ⌘K / Ctrl+K from anywhere.
 * Pages and actions are filtered right here, leads come from GET /search.
 */
export function CommandPalette({ groups, admin }: { groups: NavGroup[]; admin: boolean }) {
  const router = useRouter();
  const startTour = useStartTour();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; hits: SearchHit[]; failed?: boolean } | null>(null);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const q = query.trim();
  const searching = q.length >= 2;

  useEffect(() => {
    const show = () => {
      setQuery("");
      setActive(0);
      setOpen(true);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      // Another dialog is asking something: answer that first.
      const other = document.querySelector("dialog[open]");
      if (!other) show();
      else if (other.contains(input.current)) setOpen(false);
    };
    window.addEventListener(OPEN_EVENT, show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!searching) return;
    const abort = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/search?q=${encodeURIComponent(q)}`, { signal: abort.signal });
        if (!res.ok) throw new Error(String(res.status));
        const { hits } = (await res.json()) as { hits: SearchHit[] };
        setFound({ query: q, hits });
      } catch {
        if (!abort.signal.aborted) setFound({ query: q, hits: [], failed: true });
      }
    }, 140);
    return () => {
      clearTimeout(t);
      abort.abort();
    };
  }, [q, searching]);

  const entries = useMemo(() => {
    const go = (href: string) => () => router.push(href);
    const pages: Entry[] = groups.flatMap((g) =>
      g.items.map((i) => ({
        id: `page-${i.href}`,
        section: "Seiten",
        title: i.label,
        keywords: i.keywords,
        icon: glyph(i.icon),
        run: go(i.href),
      })),
    );
    pages.push({
      id: "page-konto",
      section: "Seiten",
      title: "Mein Zugang",
      keywords: "passwort name profil einstellungen konto",
      icon: glyph("user"),
      run: go("/konto"),
    });
    pages.push({
      id: "page-handy",
      section: "Seiten",
      title: "Push aufs Handy",
      keywords: "benachrichtigung mitteilung app iphone android installieren",
      icon: glyph("bell"),
      run: go("/handy"),
    });
    const actions: Entry[] = [
      {
        id: "new-leads",
        section: "Aktionen",
        title: "Neue Leads anzeigen",
        keywords: "offen unbearbeitet",
        icon: glyph("leads"),
        run: go("/leads?status=new"),
      },
      {
        id: "export",
        section: "Aktionen",
        title: "Alle Leads als CSV herunterladen",
        keywords: "export excel",
        icon: glyph("download"),
        // A download, not a page the router could open.
        run: () => {
          const link = document.createElement("a");
          link.href = "/leads/export?status=all";
          link.download = "";
          link.click();
        },
      },
      ...(admin
        ? [
            {
              id: "new-client",
              section: "Aktionen",
              title: "Neuen Kunden anlegen",
              icon: glyph("plus"),
              run: go("/admin/clients/new"),
            },
            {
              id: "demo",
              section: "Aktionen",
              title: "Demo öffnen",
              keywords: "testen vorschau kundenansicht beispiel",
              icon: glyph("play"),
              // A full page load, see AccountRows.
              run: () => {
                const link = document.createElement("a");
                link.href = "/demo";
                link.click();
              },
            },
          ]
        : []),
      {
        id: "theme",
        section: "Aktionen",
        title: "Helle oder dunkle Ansicht",
        keywords: "theme dark mode dunkel",
        icon: glyph("moon"),
        run: toggleTheme,
      },
      {
        id: "tour",
        section: "Aktionen",
        title: "Rundgang starten",
        keywords: "hilfe tutorial",
        icon: glyph("help"),
        run: startTour,
      },
    ];
    const fixed = [...pages, ...actions].filter((e) => matchesQuery(`${e.title} ${e.keywords ?? ""}`, q));
    // Results for the previous letters stay until the next ones are there.
    const hits = searching && found ? found.hits : [];
    const results: Entry[] = hits.map((h) => ({
      id: `${h.kind}-${h.id}`,
      section: h.kind === "lead" ? "Leads" : "Kunden",
      title: h.title,
      detail: h.detail,
      icon: <Avatar name={h.title} className="size-8" />,
      after: h.kind === "lead" ? <StatusBadge status={h.status} /> : undefined,
      run: go(h.kind === "lead" ? `/leads/${h.id}` : `/admin/clients/${h.id}`),
    }));
    return [...results, ...fixed];
  }, [admin, found, groups, q, router, searching, startTour]);

  const index = Math.min(active, Math.max(0, entries.length - 1));
  const loading = searching && found?.query !== q;

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const choose = (entry: Entry | undefined) => {
    if (!entry) return;
    setOpen(false);
    entry.run();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      if (entries.length > 0) setActive((index + step + entries.length) % entries.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(entries[index]);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      label="Suche"
      className="max-sm:h-[88dvh] sm:mt-[14dvh] sm:max-w-xl"
    >
      <div className="flex h-full flex-col sm:max-h-[min(30rem,70dvh)]">
        <div className="border-line relative flex items-center gap-3 border-b px-4">
          <Icon name="search" className={`text-muted size-[18px] ${loading ? "animate-pulse" : ""}`} />
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded
            aria-controls="command-list"
            aria-activedescendant={entries[index] ? `command-${entries[index].id}` : undefined}
            aria-label="Leads, Seiten und Aktionen suchen"
            placeholder="Name, Telefon, PLZ oder Seite"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            className="h-13 min-w-0 flex-1 bg-transparent text-base outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-muted -mr-1 p-1 text-sm sm:hidden"
          >
            Schließen
          </button>
          <span className="max-sm:hidden">
            <Kbd>Esc</Kbd>
          </span>
        </div>

        <div
          ref={list}
          id="command-list"
          role="listbox"
          aria-label="Ergebnisse"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
        >
          {entries.map((e, i) => (
            <div key={e.id} role="presentation">
              {e.section !== entries[i - 1]?.section && (
                <p role="presentation" className="text-muted px-2.5 pt-2.5 pb-1.5 text-xs">
                  {e.section}
                </p>
              )}
              <div
                id={`command-${e.id}`}
                role="option"
                aria-selected={i === index}
                onPointerMove={() => i !== index && setActive(i)}
                onClick={() => choose(e)}
                className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-sm ${
                  i === index ? "bg-press" : ""
                }`}
              >
                {e.icon}
                <span className="min-w-0 flex-1 pl-0.5">
                  <span className="block truncate font-medium">{e.title}</span>
                  {e.detail && <span className="text-muted block truncate text-xs">{e.detail}</span>}
                </span>
                {e.after}
                <Icon
                  name="enter"
                  className={`text-muted mr-1 size-4 max-sm:hidden ${i === index ? "" : "invisible"}`}
                />
              </div>
            </div>
          ))}
          {entries.length === 0 && !loading && (
            <p className="text-muted px-6 py-12 text-center text-sm" role="status">
              {found?.failed
                ? "Die Suche ist gerade nicht erreichbar. Bitte versuchen Sie es gleich noch einmal."
                : `Nichts gefunden zu „${q}“.`}
            </p>
          )}
        </div>

        <div className="border-line text-muted flex items-center gap-4 border-t px-4 py-2.5 text-xs max-sm:hidden">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> wählen
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>↵</Kbd> öffnen
          </span>
        </div>
      </div>
    </Modal>
  );
}
