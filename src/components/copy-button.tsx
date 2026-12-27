"use client";

import { useState } from "react";
import { Icon } from "./icons";
import { secondaryButton } from "./ui";

export function CopyButton({ text, label = "Kopieren" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className={secondaryButton}
    >
      <Icon
        key={String(copied)}
        name={copied ? "check" : "copy"}
        className={`size-4 ${copied ? "animate-pop text-ok" : "text-muted"}`}
      />
      <span aria-live="polite">{copied ? "Kopiert" : label}</span>
    </button>
  );
}
