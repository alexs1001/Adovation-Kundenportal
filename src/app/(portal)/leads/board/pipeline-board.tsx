"use client";

import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
} from "@dnd-kit/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/icons";
import { inputClass, primaryButton, secondaryButton } from "@/components/ui";
import type { LeadStatus } from "@/lib/database.types";
import { formatCurrency, parseDecimal, telHref } from "@/lib/format";
import {
  BOARD_COLUMNS,
  BOARD_EXITS,
  moveLead,
  type Board,
  type BoardColumn,
  type BoardColumnStatus,
  type BoardExitStatus,
  type BoardLead,
} from "@/lib/leads/board";
import { isLeadStatus, LEAD_STATUSES, STATUS_LABELS } from "@/lib/leads/constants";
import { filtersToHref, type FilterValues } from "@/lib/leads/filter-href";
import { moveCard } from "./actions";

const COLUMN_DOTS: Record<BoardColumnStatus, string> = {
  new: "bg-accent",
  contacted: "bg-info",
  appointment: "bg-warn",
  won: "bg-ok",
};

const EMPTY_TEXT: Record<BoardColumnStatus, string> = {
  new: "Kein neuer Lead.",
  contacted: "Hierher, sobald Sie angerufen haben.",
  appointment: "Hierher, sobald ein Termin steht.",
  won: "Hierher, sobald der Auftrag da ist.",
};

interface Notice {
  text: string;
  error?: boolean;
  leadId?: string;
  undo?: { lead: BoardLead; to: LeadStatus };
}

/** The exit bar lies on top of the columns, so it wins where both are under the pointer. */
const collisions: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const exit = hits.find((h) => (BOARD_EXITS as readonly unknown[]).includes(h.id));
  return exit ? [exit] : hits;
};

const targetLabel = (id: unknown) => (isLeadStatus(id) ? STATUS_LABELS[id] : "");

const announcements: Announcements = {
  onDragStart: () => "Karte aufgenommen.",
  onDragOver: ({ over }) => (over ? `Über „${targetLabel(over.id)}“.` : undefined),
  onDragEnd: ({ over }) => (over ? `Abgelegt bei „${targetLabel(over.id)}“.` : "Nicht verschoben."),
  onDragCancel: () => "Nicht verschoben.",
};

export function PipelineBoard({ board: serverBoard, filters }: { board: Board; filters: FilterValues }) {
  const router = useRouter();
  // Cards move at once; if the server refuses, React falls back to its last answer.
  const [board, applyMove] = useOptimistic(serverBoard, moveLead);
  const [, startTransition] = useTransition();
  const [dragged, setDragged] = useState<BoardLead | null>(null);
  const [question, setQuestion] = useState<{ lead: BoardLead; to: LeadStatus } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const sensors = useSensors(
    // A few pixels of tolerance keep a click on the card a click.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Holding the finger picks up the card, swiping still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  const save = (lead: BoardLead, to: LeadStatus, dealValue = "") => {
    setNotice(null);
    startTransition(async () => {
      applyMove({ lead, to, dealValue: parseDecimal(dealValue) });
      const result = await moveCard({ leadId: lead.id, from: lead.status, to, dealValue }).catch(() => ({
        error: "Keine Verbindung. Der Lead wurde nicht verschoben.",
      }));
      if (result.error) {
        setNotice({ text: result.error, error: true });
        router.refresh();
        return;
      }
      setNotice({
        text: `${lead.title}: ${STATUS_LABELS[to]}`,
        leadId: lead.id,
        // Leaving "Auftrag" was confirmed before, and its value is gone.
        undo: lead.status === "won" ? undefined : { lead: { ...lead, status: to }, to: lead.status },
      });
    });
  };

  const requestMove = (lead: BoardLead, to: LeadStatus) => {
    if (to === lead.status) return;
    if (to === "won" || lead.status === "won") setQuestion({ lead, to });
    else save(lead, to);
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(t);
  }, [notice]);

  return (
    <DndContext
      id="lead-board"
      sensors={sensors}
      collisionDetection={collisions}
      // Only the board and its columns scroll while dragging, never the page underneath.
      // Slower than the default, so a finger at the edge does not skip a column.
      autoScroll={{ acceleration: 4, canScroll: (el) => el !== document.scrollingElement }}
      accessibility={{ announcements }}
      onDragStart={({ active }) => setDragged((active.data.current?.lead as BoardLead | undefined) ?? null)}
      onDragCancel={() => setDragged(null)}
      onDragEnd={({ over }) => {
        setDragged(null);
        if (dragged && over && isLeadStatus(over.id)) requestMove(dragged, over.id);
      }}
    >
      <div
        className={`-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:px-8 xl:mx-0 xl:grid xl:grid-cols-4 xl:overflow-visible xl:px-0 ${
          dragged ? "" : "max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-4"
        }`}
      >
        {BOARD_COLUMNS.map((status) => (
          <Column
            key={status}
            status={status}
            column={board.columns[status]}
            allHref={filtersToHref({ ...filters, status })}
            highlightId={notice?.leadId}
            onMove={requestMove}
          />
        ))}
      </div>

      <p className="text-muted mt-5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span>Nichts geworden:</span>
        {BOARD_EXITS.map((status) => (
          <Link
            key={status}
            href={filtersToHref({ ...filters, status })}
            className="hover:text-ink underline underline-offset-4"
          >
            {STATUS_LABELS[status]} ({board.exits[status]})
          </Link>
        ))}
      </p>

      {dragged && <ExitBar />}
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div className="cursor-grabbing">
            <CardBody lead={dragged} lifted />
          </div>
        )}
      </DragOverlay>

      {notice && !dragged && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 lg:bottom-6 lg:left-64">
          <div
            role={notice.error ? "alert" : "status"}
            className="bg-panel dark:border-line-strong pointer-events-auto flex max-w-md min-w-0 items-center gap-4 rounded-xl px-4 py-3 text-sm text-white shadow-lg dark:border"
          >
            <span className="min-w-0 break-words">{notice.text}</span>
            {notice.undo && (
              <button
                type="button"
                onClick={() => save(notice.undo!.lead, notice.undo!.to)}
                className="shrink-0 font-semibold underline underline-offset-4"
              >
                Rückgängig
              </button>
            )}
          </div>
        </div>
      )}

      {question && (
        <OrderDialog
          lead={question.lead}
          to={question.to}
          onCancel={() => setQuestion(null)}
          onConfirm={(dealValue) => {
            setQuestion(null);
            save(question.lead, question.to, dealValue);
          }}
        />
      )}
    </DndContext>
  );
}

function Column({
  status,
  column,
  allHref,
  highlightId,
  onMove,
}: {
  status: BoardColumnStatus;
  column: BoardColumn;
  allHref: string;
  highlightId?: string;
  onMove: (lead: BoardLead, to: LeadStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const headingId = `board-${status}`;
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={`flex h-[62dvh] min-h-80 w-[82%] shrink-0 snap-start flex-col rounded-2xl border transition-colors sm:w-72 lg:h-[calc(100dvh-17rem)] xl:w-auto ${
        isOver ? "border-accent bg-accent-soft" : "border-line bg-line/40 dark:bg-subtle/50"
      }`}
    >
      <header className="px-3.5 pt-3.5 pb-2.5">
        <div className="flex items-center gap-2">
          <span aria-hidden className={`size-2 rounded-full ${COLUMN_DOTS[status]}`} />
          <h2 id={headingId} className="text-sm font-semibold">
            {STATUS_LABELS[status]}
          </h2>
          <span className="text-muted ml-auto text-sm tabular-nums">{column.total}</span>
        </div>
        {status === "won" && column.value > 0 && (
          <p className="mt-1 text-lg font-semibold tracking-tight tabular-nums">
            {formatCurrency(column.value)}
          </p>
        )}
      </header>
      <ul aria-labelledby={headingId} className="flex-1 space-y-2 overflow-y-auto px-2 pb-2">
        {column.leads.map((lead) => (
          <DraggableCard key={lead.id} lead={lead} highlighted={lead.id === highlightId} onMove={onMove} />
        ))}
        {column.leads.length === 0 && (
          <li className="text-muted px-3 py-8 text-center text-sm">{EMPTY_TEXT[status]}</li>
        )}
        {column.total > column.leads.length && (
          <li className="px-2 py-3 text-center text-sm">
            <Link href={allHref} className="hover:text-accent-text font-medium underline underline-offset-4">
              Alle {column.total} in der Liste zeigen
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}

function DraggableCard({
  lead,
  highlighted,
  onMove,
}: {
  lead: BoardLead;
  highlighted: boolean;
  onMove: (lead: BoardLead, to: LeadStatus) => void;
}) {
  // Without dnd-kit's ARIA attributes: keyboard and screen reader users move cards with the select.
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: lead.id, data: { lead } });
  return (
    <li
      ref={setNodeRef}
      {...listeners}
      className={`cursor-grab touch-manipulation select-none [-webkit-touch-callout:none] ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      <CardBody lead={lead} highlighted={highlighted} onMove={onMove} />
    </li>
  );
}

const cardAction =
  "relative z-10 inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-line text-muted transition hover:border-line-strong hover:text-ink";

function CardBody({
  lead,
  highlighted = false,
  lifted = false,
  onMove,
}: {
  lead: BoardLead;
  highlighted?: boolean;
  lifted?: boolean;
  onMove?: (lead: BoardLead, to: LeadStatus) => void;
}) {
  return (
    <article
      className={`bg-surface relative rounded-xl border p-3 transition ${
        lifted
          ? "border-accent rotate-2 shadow-xl"
          : highlighted
            ? "border-accent ring-accent/20 ring-3"
            : "border-line hover:border-line-strong"
      }`}
    >
      <Link
        href={`/leads/${lead.id}?von=board`}
        draggable={false}
        className="block text-[15px] leading-5 font-semibold break-words after:absolute after:inset-0 after:rounded-xl"
      >
        {lead.title}
        {lead.isTest && <span className="text-muted ml-2 text-xs font-normal">(Test)</span>}
      </Link>
      {lead.problem && <p className="mt-1 line-clamp-2 text-[13px] leading-[1.125rem]">{lead.problem}</p>}
      {lead.clientName && <p className="text-muted mt-1 truncate text-xs">{lead.clientName}</p>}
      <div className="mt-2 flex items-end gap-2">
        <div className="text-muted min-w-0 flex-1 text-xs leading-[1.125rem]">
          {lead.dealValue !== null && (
            <p className="text-ok text-sm font-semibold tabular-nums">{formatCurrency(lead.dealValue)}</p>
          )}
          <p className="truncate">{lead.postalCode || "Ohne PLZ"}</p>
          <p className="truncate">{lead.age}</p>
        </div>
        <div
          className={`${cardAction} focus-within:outline-accent focus-within:outline-2 focus-within:outline-offset-2`}
        >
          <Icon name="move" className="size-[18px]" />
          <select
            aria-label={`${lead.title} verschieben`}
            title="Verschieben"
            value={lead.status}
            onChange={(e) => onMove?.(lead, e.target.value as LeadStatus)}
            // Opens the native picker instead of starting a drag.
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            // 16px keeps iOS from zooming in.
            className="bg-surface text-ink absolute inset-0 size-full cursor-pointer text-base opacity-0"
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        {lead.phone && (
          <a
            href={telHref(lead.phone)}
            draggable={false}
            aria-label={`${lead.title} anrufen`}
            title={lead.phone}
            className={
              lead.status === "new"
                ? "bg-accent hover:bg-accent-strong relative z-10 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-white transition"
                : cardAction
            }
          >
            <Icon name="phone" className="size-[18px]" />
          </a>
        )}
      </div>
    </article>
  );
}

/** Drop targets for leads that came to nothing. Only there while a card is being dragged. */
function ExitBar() {
  return (
    <div className="border-line bg-surface fixed inset-x-0 bottom-0 z-30 flex gap-3 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:left-64 lg:px-8">
      {BOARD_EXITS.map((status) => (
        <ExitTarget key={status} status={status} />
      ))}
    </div>
  );
}

function ExitTarget({ status }: { status: BoardExitStatus }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <div
      ref={setNodeRef}
      className={`flex h-16 flex-1 items-center justify-center rounded-xl border-2 border-dashed text-sm font-medium transition-colors ${
        isOver ? "border-ink bg-ink text-background" : "border-line-strong text-muted"
      }`}
    >
      {STATUS_LABELS[status]}
    </div>
  );
}

/** Asks for the order value, or confirms that an order and its value are taken back. */
function OrderDialog({
  lead,
  to,
  onCancel,
  onConfirm,
}: {
  lead: BoardLead;
  to: LeadStatus;
  onCancel: () => void;
  onConfirm: (dealValue: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState(false);
  const won = to === "won";

  useEffect(() => ref.current?.showModal(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="order-dialog-title"
      onClose={onCancel}
      className="bg-surface text-ink border-line m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border p-6 backdrop:bg-black/50"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = String(new FormData(e.currentTarget).get("dealValue") ?? "").trim();
          const amount = parseDecimal(value);
          if (value !== "" && (amount === null || amount < 0)) setError(true);
          else onConfirm(value);
        }}
      >
        <h2 id="order-dialog-title" className="text-lg font-semibold tracking-tight">
          {won ? "Auftrag gewonnen!" : "Auftrag zurücknehmen?"}
        </h2>
        <p className="text-muted mt-1 text-sm leading-6">
          {won
            ? `Was ist der Auftrag von ${lead.title} wert? Sie können das Feld auch leer lassen.`
            : `${lead.title} steht dann auf „${STATUS_LABELS[to]}“.${
                lead.dealValue !== null
                  ? ` Der Auftragswert von ${formatCurrency(lead.dealValue)} wird gelöscht.`
                  : ""
              }`}
        </p>
        {won && (
          <label className="mt-5 block">
            <span className="text-sm font-medium">Auftragswert (€, netto)</span>
            <input
              name="dealValue"
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              placeholder="z. B. 12500"
              aria-invalid={error}
              onChange={() => setError(false)}
              className={`mt-1.5 ${inputClass}`}
            />
          </label>
        )}
        {error && (
          <p className="text-bad mt-2 text-sm" role="alert">
            Bitte geben Sie eine Zahl ein, z. B. 12500.
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onCancel} className={secondaryButton}>
            Abbrechen
          </button>
          <button type="submit" className={primaryButton}>
            {won ? "Als Auftrag speichern" : "Zurücknehmen"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
