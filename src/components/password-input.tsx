"use client";

import { useState } from "react";

/** Password field with a "show" toggle, so typing on a phone is less error-prone. */
export function PasswordInput({
  name,
  label,
  autoComplete,
  className,
  hint,
}: {
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  className: string;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  const id = `pw-${name}`;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={visible ? "text" : "password"}
          name={name}
          required
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={`${className} pr-24`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-controls={id}
          className="text-muted absolute inset-y-0 right-0 px-4 text-sm hover:text-zinc-900"
        >
          {visible ? "Verbergen" : "Anzeigen"}
        </button>
      </div>
      {hint && <p className="text-muted mt-1.5 text-xs leading-5">{hint}</p>}
    </div>
  );
}
