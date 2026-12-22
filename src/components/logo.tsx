import Image from "next/image";
import { BRAND } from "@/lib/brand";

/** Logo for the dark panel (sidebar, header, login): the black original shown in white. */
export function Logo({ className = "", size = "md" }: { className?: string; size?: "md" | "lg" }) {
  return (
    <Image
      src="/adovation-logo.png"
      alt={BRAND.name}
      width={1063}
      height={226}
      priority
      className={`h-auto brightness-0 invert ${size === "lg" ? "w-44" : "w-32"} ${className}`}
    />
  );
}
