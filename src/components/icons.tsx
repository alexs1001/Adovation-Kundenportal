import type { ReactNode } from "react";

/** Line icons on a 20×20 grid, colored by the surrounding text color. */
const PATHS = {
  leads: (
    <>
      <path d="M3 11h4l1.5 2.5h3L13 11h4" />
      <path d="M5.2 4h9.6L17 11v4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4L5.2 4Z" />
    </>
  ),
  list: <path d="M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01" />,
  board: (
    <>
      <rect x="3" y="3.5" width="3.800" height="13" rx="1" />
      <rect x="8.1" y="3.5" width="3.800" height="9" rx="1" />
      <rect x="13.2" y="3.5" width="3.800" height="6" rx="1" />
    </>
  ),
  move: <path d="M3 7h13m0 0-3-3m3 3-3 3M17 13.500H4m0 0 3-3m-3 3 3 3" />,
  clients: (
    <>
      <path d="M4 17V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v13" />
      <path d="M12 8h3a1 1 0 0 1 1 1v8M2.5 17h15M7 6.5h2M7 9.500h2M7 12.500h2" />
    </>
  ),
  reports: <path d="M3 17h14M5 17v-5M10 17V4M15 17V8.5" />,
  performance: (
    <>
      <path d="M3 13.5 7.5 9l3 3L17 5.5" />
      <path d="M12.5 5.500H17V10" />
    </>
  ),
  search: (
    <>
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.2 13.2 3.8 3.8" />
    </>
  ),
  phone: (
    <path d="M4.5 3h2.700l1.3 3.5-1.7 1.200a9 9 0 0 0 5.5 5.500l1.2-1.700L17 12.800v2.700A1.5 1.5 0 0 1 15.5 17 12.5 12.5 0 0 1 3 4.5 1.5 1.5 0 0 1 4.5 3Z" />
  ),
  mail: (
    <>
      <rect x="2.5" y="4" width="15" height="12" rx="1.5" />
      <path d="m3 5.5 7 5.5 7-5.5" />
    </>
  ),
  download: <path d="M10 3v9m0 0 3.5-3.500M10 12 6.5 8.500M3.5 16.500h13" />,
  plus: <path d="M10 4v12M4 10h12" />,
  chevron: <path d="m7.5 4.5 5.5 5.5-5.5 5.5" />,
  back: <path d="M12.5 4.5 7 10l5.5 5.5" />,
  sun: (
    <>
      <circle cx="10" cy="10" r="3.2" />
      <path d="M10 2.500v1.700M10 15.800v1.700M2.5 10h1.700M15.8 10h1.700M4.7 4.700l1.2 1.200M14.1 14.100l1.2 1.200M4.7 15.300l1.2-1.200M14.1 5.900l1.2-1.2" />
    </>
  ),
  moon: <path d="M16.5 12A7 7 0 0 1 8 3.5 7 7 0 1 0 16.5 12Z" />,
  logout: <path d="M8 3.500H4.500a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1H8M12.5 6.5 16 10l-3.5 3.500M16 10H7.5" />,
  key: (
    <>
      <circle cx="6.8" cy="13.2" r="3.3" />
      <path d="m9.2 10.8 7-7M13.5 6.500l2 2" />
    </>
  ),
  check: <path d="m4 10.5 4 4 8-9" />,
  note: <path d="M4 3.500h12v9l-4 4H4v-13ZM12 16.500v-4h4M7 7h6M7 10h4" />,
  today: (
    <>
      <rect x="3" y="4" width="14" height="13" rx="1.5" />
      <path d="M3 8h14M7 2.5v3M13 2.500v3M7.5 12.500l1.800 1.800 3.500-3.600" />
    </>
  ),
  bell: <path d="M5 13.500V9a5 5 0 0 1 10 0v4.500l1.5 1.500h-13L5 13.500ZM8.5 17h3" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
