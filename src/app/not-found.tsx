import Link from "next/link";
import { primaryButton } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col items-start justify-center px-6 py-16">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.025em]">Nicht gefunden</h1>
      <p className="text-muted mt-2 text-sm leading-6">
        Diese Seite gibt es nicht oder Sie haben keinen Zugriff darauf.
      </p>
      <Link href="/" className={`${primaryButton} mt-6`}>
        Zur Übersicht
      </Link>
    </div>
  );
}
