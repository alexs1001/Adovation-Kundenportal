"use client";

import { useState } from "react";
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
      {copied ? "Kopiert ✓" : label}
    </button>
  );
}
