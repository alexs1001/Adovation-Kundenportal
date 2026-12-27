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
  play: <path d="M6.500 4.250v11.500l9-5.750-9-5.750Z" />,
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
  copy: (
    <>
      <rect x="7" y="7" width="9.5" height="9.5" rx="1.500" />
      <path d="M13 7V5a1.500 1.500 0 0 0-1.500-1.500H5A1.500 1.500 0 0 0 3.500 5v6.500A1.500 1.500 0 0 0 5 13h2" />
    </>
  ),
  note: <path d="M4 3.500h12v9l-4 4H4v-13ZM12 16.500v-4h4M7 7h6M7 10h4" />,
  today: (
    <>
      <rect x="3" y="4" width="14" height="13" rx="1.5" />
      <path d="M3 8h14M7 2.5v3M13 2.500v3M7.5 12.500l1.800 1.800 3.500-3.600" />
    </>
  ),
  help: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M8 8a2 2 0 1 1 2.900 1.800c-.6.3-.9.7-.9 1.400M10 13.700h.01" />
    </>
  ),
  dashboard: (
    <>
      <rect x="3" y="3" width="6" height="7.500" rx="1.500" />
      <rect x="11.500" y="3" width="5.500" height="4.500" rx="1.500" />
      <rect x="3" y="13" width="6" height="4" rx="1.500" />
      <rect x="11.500" y="10" width="5.500" height="7" rx="1.500" />
    </>
  ),
  more: <path d="M3.500 6.500h13M3.500 13.500h13" />,
  sidebar: (
    <>
      <rect x="2.750" y="3.750" width="14.500" height="12.500" rx="2.250" />
      <path d="M7.750 3.750v12.500" />
    </>
  ),
  arrow: <path d="M6.500 13.500 13.500 6.500M7.500 6.500h6v6" />,
  clock: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4.200l2.700 1.600" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4.250" width="14" height="12.500" rx="2" />
      <path d="M3 8.250h14M6.750 2.750v3M13.250 2.750v3" />
    </>
  ),
  updown: <path d="m6.750 7.750 3.250-3.250 3.250 3.250M6.750 12.250 10 15.500l3.250-3.250" />,
  down: <path d="m6 8 4 4 4-4" />,
  close: <path d="m5.500 5.500 9 9M14.500 5.500l-9 9" />,
  user: (
    <>
      <circle cx="10" cy="7" r="3.250" />
      <path d="M3.750 16.750c.6-3 3-4.750 6.250-4.750s5.650 1.750 6.250 4.750" />
    </>
  ),
  euro: <path d="M14.500 5.600A5.500 5.500 0 1 0 14.500 14.400M3.500 8.600h7.500M3.500 11.400h7" />,
  enter: <path d="M15.500 5v4a2 2 0 0 1-2 2H4.500m0 0 3.250-3.250M4.500 11l3.250 3.250" />,
  alert: (
    <>
      <path d="M10 3.250 17.500 16.250h-15L10 3.250Z" />
      <path d="M10 8.250v3.500M10 13.900h.01" />
    </>
  ),
  campaign: (
    <>
      <circle cx="10" cy="10" r="7" />
      <circle cx="10" cy="10" r="3.250" />
      <path d="M10 10h.01" />
    </>
  ),
  website: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M3 10h14M10 3c2 2 3 4.300 3 7s-1 5-3 7c-2-2-3-4.300-3-7s1-5 3-7Z" />
    </>
  ),
  megaphone: (
    <>
      <path d="M3.500 8.500v3a1 1 0 0 0 1 1H7l7.500 3.500v-12L7 7.500H4.500a1 1 0 0 0-1 1Z" />
      <path d="M6.500 12.500 7.500 17M17 8.750v2.500" />
    </>
  ),
  chat: (
    <>
      <path d="M4.500 3.500h11a1.500 1.500 0 0 1 1.500 1.500v7a1.500 1.500 0 0 1-1.500 1.500H9.500L6 16.750V13.500H4.500A1.500 1.500 0 0 1 3 12V5a1.500 1.500 0 0 1 1.500-1.500Z" />
      <path d="M6.750 7h6.500M6.750 10h4" />
    </>
  ),
  send: <path d="M10 16V4.500M5 9.250 10 4.250l5 5" />,
  attach: (
    <path d="m16 9.500-5.750 5.750a3.500 3.500 0 0 1-5-5l6-6a2.300 2.300 0 0 1 3.300 3.300l-5.900 5.900a1.100 1.100 0 0 1-1.600-1.600L12.250 6.600" />
  ),
  reply: <path d="M8 5 3.500 9.500 8 14M4 9.500h7.500a5 5 0 0 1 5 5v1" />,
  edit: (
    <path d="m4 16 .75-3.250L13.250 4.250a1.400 1.400 0 0 1 2 0l.5.5a1.400 1.400 0 0 1 0 2L7.250 15.250 4 16ZM11.750 5.750l2.500 2.500" />
  ),
  trash: (
    <path d="M3.500 5.500h13M8 5.500V3.500h4v2M5 5.500l.75 11h8.500l.75-11M8.500 8.750v4.500M11.500 8.750v4.500" />
  ),
  file: <path d="M5 3h6.500L15.500 7v10H5V3ZM11.250 3v4.250h4.250" />,
  dots: <path d="M5 10h.01M10 10h.01M15 10h.01" strokeWidth="2.200" />,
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
