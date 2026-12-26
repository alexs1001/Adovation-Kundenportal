"use client";

import { usePendingNavigation } from "./pending";
import { selectClass } from "./ui";

/** Select whose options are pages, e.g. one client or all. Applies immediately. */
export function FilterSelect({
  label,
  value,
  options,
  className = "",
}: {
  label: string;
  value: string;
  options: { value: string; label: string; href: string }[];
  className?: string;
}) {
  const { navigate } = usePendingNavigation();
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => {
        const option = options.find((o) => o.value === e.target.value);
        if (option) navigate(option.href);
      }}
      className={`${selectClass} ${className}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
