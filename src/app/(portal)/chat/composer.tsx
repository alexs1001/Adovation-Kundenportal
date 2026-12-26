"use client";

import { useLayoutEffect, useRef } from "react";
import { Icon } from "@/components/icons";
import { BODY_MAX, FILE_ACCEPT, formatFileSize, type ChatMessage } from "@/lib/chat/chat";

const iconButton =
  "flex size-10 shrink-0 items-center justify-center rounded-lg transition-[background-color,color,opacity,transform] active:scale-95 disabled:pointer-events-none disabled:opacity-40";

/** Field to write in, for new messages and for changing an old one. */
export function Composer({
  text,
  onText,
  file,
  onFile,
  replyTo,
  editing,
  onCancel,
  onSubmit,
  placeholder,
}: {
  text: string;
  onText: (text: string) => void;
  file: File | null;
  onFile: (file: File | null) => void;
  replyTo: ChatMessage | null;
  editing: boolean;
  /** Leaves replying or editing. */
  onCancel: () => void;
  onSubmit: () => void;
  placeholder: string;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const ready = text.trim() !== "" || (file !== null && !editing);

  // Grows with the text up to its max-height.
  useLayoutEffect(() => {
    const el = field.current!;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  useLayoutEffect(() => {
    if (editing || replyTo) field.current!.focus();
  }, [editing, replyTo]);

  const submit = () => {
    if (!ready) return;
    onSubmit();
    field.current!.focus();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4"
    >
      <div className="border-line-strong bg-surface shadow-control focus-within:border-muted/60 rounded-2xl border transition-colors">
        {(replyTo || editing) && (
          <div className="border-line flex items-center gap-2 border-b py-1 pr-1 pl-3 text-[13px]">
            <Icon name={editing ? "edit" : "reply"} className="text-muted size-4" />
            <p className="min-w-0 flex-1 truncate">
              {editing ? "Nachricht bearbeiten" : `Antwort an ${replyTo!.author}`}
            </p>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Abbrechen"
              className={`${iconButton} text-muted`}
            >
              <Icon name="close" className="size-4" />
            </button>
          </div>
        )}
        {file && !editing && (
          <div className="border-line flex items-center gap-2 border-b py-1 pr-1 pl-3 text-[13px]">
            <Icon name="attach" className="text-muted size-4" />
            <p className="min-w-0 flex-1 truncate">
              {file.name} <span className="text-muted">({formatFileSize(file.size)})</span>
            </p>
            <button
              type="button"
              onClick={() => onFile(null)}
              aria-label="Datei entfernen"
              className={`${iconButton} text-muted`}
            >
              <Icon name="close" className="size-4" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-1 p-1">
          {!editing && (
            <>
              <input
                ref={picker}
                type="file"
                accept={FILE_ACCEPT}
                aria-label="Datei auswählen"
                className="hidden"
                onChange={(e) => {
                  onFile(e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => picker.current!.click()}
                aria-label="Bild oder Datei anhängen"
                className={`${iconButton} text-muted hover:bg-hover hover:text-ink`}
              >
                <Icon name="attach" />
              </button>
            </>
          )}
          <textarea
            ref={field}
            rows={1}
            value={text}
            maxLength={BODY_MAX}
            placeholder={placeholder}
            aria-label={editing ? "Nachricht bearbeiten" : "Nachricht"}
            onChange={(e) => onText(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.files[0];
              if (!pasted || editing) return;
              e.preventDefault();
              onFile(pasted);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && (editing || replyTo)) onCancel();
              // On phones the key makes a new line, there the button sends.
              const sends = e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing;
              if (!sends || !window.matchMedia("(hover: hover)").matches) return;
              e.preventDefault();
              submit();
            }}
            className="block max-h-40 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-base leading-6 outline-none"
          />
          <button
            type="submit"
            disabled={!ready}
            aria-label={editing ? "Änderung speichern" : "Senden"}
            className={`${iconButton} bg-action text-on-action hover:bg-action-strong`}
          >
            <Icon name={editing ? "check" : "send"} />
          </button>
        </div>
      </div>
    </form>
  );
}
