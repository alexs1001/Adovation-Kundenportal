import { redirect } from "next/navigation";
import { MessageBody } from "@/components/message-dialog";
import { EmptyState, Page, PageHeader, surface } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { formatDate } from "@/lib/format";
import { listMyMessages } from "@/lib/messages-queries";
import { ConfirmButton } from "./confirm-button";

export const metadata = { title: pageTitle("Ankündigungen") };

/** All messages from Adovation to read again. */
export default async function MessagesPage() {
  const session = await requireSession();
  if (session.profile.role === "admin") redirect("/admin/messages");
  const messages = await listMyMessages(session);

  return (
    <Page className="max-w-3xl space-y-6">
      <PageHeader title="Ankündigungen" subtitle="Mitteilungen vom Adovation-Team." />
      <div data-tour="messages">
        {messages.length === 0 ? (
          <EmptyState title="Noch keine Ankündigungen" icon="megaphone">
            Wenn Adovation Ihnen etwas mitteilt, öffnet es sich auf dem Dashboard und steht danach hier.
          </EmptyState>
        ) : (
          <ul className="space-y-4">
            {messages.map((m) => (
              <li key={m.id} className={`${surface} p-5 sm:p-6`}>
                <article aria-labelledby={`message-${m.id}`}>
                  <p className="text-muted flex items-center gap-2 text-[13px]">
                    {!m.read && <span aria-hidden className="bg-accent size-1.5 rounded-full" />}
                    {formatDate(m.createdAt)}
                    {!m.read && " · Neu"}
                  </p>
                  <h2
                    id={`message-${m.id}`}
                    className="mt-1 mb-3 text-lg leading-7 font-semibold tracking-[-0.015em] break-words"
                  >
                    {m.title}
                  </h2>
                  <MessageBody message={m} />
                  {!m.read && (
                    <div className="mt-5">
                      <ConfirmButton messageId={m.id} />
                    </div>
                  )}
                </article>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}
