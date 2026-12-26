import Link from "next/link";
import { Icon } from "@/components/icons";
import { h1Class, secondaryButton } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center px-6 pt-[10vh] text-center">
      <span className="border-line bg-subtle text-muted mb-5 flex size-11 items-center justify-center rounded-xl border">
        <Icon name="search" />
      </span>
      <h1 className={h1Class}>Nicht gefunden</h1>
      <p className="text-muted mt-1.5 max-w-sm text-sm leading-6 text-pretty">
        Diese Seite gibt es nicht oder Sie haben keinen Zugriff darauf.
      </p>
      <Link href="/" className={`${secondaryButton} mt-6`}>
        Zur Startseite
      </Link>
    </div>
  );
}
