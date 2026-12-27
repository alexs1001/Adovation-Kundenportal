import Link from "next/link";
import { Icon } from "@/components/icons";
import { MessageBody } from "@/components/message-dialog";
import { EmptyState, Notice, Page, PageHeader, Pill, primaryButton, surface } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { formatDateTime } from "@/lib/format";
import { listSentMessages, type SentMessage } from "@/lib/messages-queries";
import { withdrawMessageAction } from "./actions";

export const metadata = { title: pageTitle("Ankündigungen") };

export default async function AdminMessagesPage({ searchParams }: PageProps<"/admin/messages">) {
  await requireAdmin();
  const { gesendet } = await searchParams;
  const messages = await listSentMessages();
  const newMessage = (
    <Link href="/admin/messages/new" className={primaryButton}>
      <Icon name="plus" className="size-4" /> Neue Ankündigung
    </Link>
  );

  return (
    <Page className="max-w-4xl space-y-6">
      <PageHeader
        title="Ankündigungen"
        subtitle="Mitteilungen an Ihre Kunden. Sie öffnen sich groß, sobald ein Kunde sein Dashboard aufruft."
        actions={messages.length > 0 && newMessage}
      />
      {gesendet === "1" && (
        <Notice tone="ok" role="status">
          Die Ankündigung ist verschickt. Ihre Kunden sehen sie beim nächsten Öffnen des Dashboards.
        </Notice>
      )}
      <div data-tour="messages">
        {messages.length === 0 ? (
          <EmptyState title="Noch keine Ankündigung verschickt" icon="megaphone" action={newMessage}>
            Informieren Sie alle oder einzelne Kunden, z. B. über Betriebsferien oder eine neue Funktion.
          </EmptyState>
        ) : (
          <ul className="space-y-4">
            {messages.map((m) => (
              <li key={m.id} className={`${surface} p-5 sm:p-6`}>
                <Sent message={m} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}

function Sent({ message: m }: { message: SentMessage }) {
  const read = m.recipients.filter((r) => r.readers.length > 0).length;
  return (
    <article aria-labelledby={`message-${m.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`message-${m.id}`} className="text-[15px] leading-6 font-semibold break-words">
            {m.title}
          </h2>
          <p className="text-muted text-[13px]">Verschickt am {formatDateTime(m.createdAt)}</p>
        </div>
        {m.withdrawnAt ? (
          <Pill tone="neutral">Zurückgezogen</Pill>
        ) : (
          <Pill tone={read === m.recipients.length ? "ok" : "warn"}>
            Gelesen von {read} von {m.recipients.length} Kunden
          </Pill>
        )}
      </div>
      <div className="mt-4">
        <MessageBody message={m} />
      </div>
      <details className="border-line mt-5 border-t pt-4 text-sm">
        <summary className="text-muted hover:text-ink w-fit cursor-pointer select-none">
          Wer hat sie gelesen?
        </summary>
        <ul className="divide-line mt-3 divide-y">
          {m.recipients.map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-x-4 py-2">
              <span className="font-medium">{r.name}</span>
              <span className={r.readers.length > 0 ? "text-ok" : "text-muted"}>
                {r.readers.length > 0
                  ? r.readers.map((p) => (p.name ? `${p.name}, ` : "") + formatDateTime(p.at)).join(" · ")
                  : r.logins === 0
                    ? "Hat noch keinen Zugang"
                    : "Noch nicht gelesen"}
              </span>
            </li>
          ))}
        </ul>
      </details>
      {!m.withdrawnAt && (
        <form action={withdrawMessageAction} className="mt-3">
          <input type="hidden" name="id" value={m.id} />
          <button type="submit" className="text-muted hover:text-bad text-sm transition-colors">
            Ankündigung zurückziehen
          </button>
        </form>
      )}
    </article>
  );
}
