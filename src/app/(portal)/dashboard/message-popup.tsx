"use client";

import { useState } from "react";
import { MessageDialogContent, messageDialogClass } from "@/components/message-dialog";
import { Modal } from "@/components/modal";
import { useOpening } from "@/components/opening/provider";
import { primaryButton } from "@/components/ui";
import type { MessageView } from "@/lib/messages";
import { confirmMessageAction } from "../messages/actions";

/**
 * Unread messages from Adovation, one after the other. "Verstanden" is remembered for good;
 * closing in another way only hides the message until the dashboard is opened the next time.
 */
export function MessagePopup({ messages }: { messages: MessageView[] }) {
  const opening = useOpening();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const waiting = messages.filter((m) => !closed.has(m.id));
  const current = waiting[0] ?? null;
  // Stays on screen while the dialog fades out.
  const [shown, setShown] = useState(current);
  if (current && current.id !== shown?.id) setShown(current);

  const close = () => current && setClosed(new Set([...closed, current.id]));

  return (
    <Modal
      open={current !== null && !opening}
      onClose={close}
      labelledBy="message-title"
      className={messageDialogClass}
    >
      {shown && (
        <MessageDialogContent
          key={shown.id}
          message={shown}
          titleId="message-title"
          position={waiting.length > 1 ? `${waiting.length} neue Ankündigungen` : undefined}
          footer={
            <button
              type="button"
              onClick={() => {
                close();
                // If it fails, the message simply opens again next time.
                confirmMessageAction(shown.id).catch(() => {});
              }}
              className={`${primaryButton} min-h-12 w-full !text-base sm:w-auto sm:min-w-48`}
            >
              Verstanden
            </button>
          }
        />
      )}
    </Modal>
  );
}
