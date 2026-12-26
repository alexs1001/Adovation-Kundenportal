"use client";

import { useEffect } from "react";
import { EmptyState, primaryButton } from "@/components/ui";

/** Shown inside the frame, so the navigation keeps working when one page fails. */
export default function PortalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // Only the digest: messages can contain data.
    console.error(JSON.stringify({ event: "page_error", digest: error.digest ?? null }));
  }, [error]);

  return (
    <div role="alert" className="pt-[8vh]">
      <EmptyState
        title="Diese Seite konnte nicht geladen werden"
        icon="alert"
        framed={false}
        action={
          <button type="button" onClick={retry} className={primaryButton}>
            Noch einmal versuchen
          </button>
        }
      >
        Ihre Daten sind sicher. Meist hilft ein neuer Versuch. Bleibt es dabei, melden Sie sich bei Adovation.
        {error.digest && ` Fehlernummer: ${error.digest}`}
      </EmptyState>
    </div>
  );
}
