import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Nicht gefunden</h1>
      <p className="text-muted mt-2 text-sm leading-6">
        Diese Seite gibt es nicht oder Sie haben keinen Zugriff darauf.
      </p>
      <Link href="/" className="mt-6 text-sm font-medium hover:underline">
        Zur Übersicht
      </Link>
    </main>
  );
}
