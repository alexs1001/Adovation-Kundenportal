import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo";
import { Icon } from "@/components/icons";
import { secondaryButton } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { MESSAGE_SENDER, type MessageView } from "@/lib/messages";

export const messageDialogClass = "sm:max-w-2xl";

/** Text of a message; line breaks stay as typed. */
export function MessageBody({ message, large = false }: { message: MessageView; large?: boolean }) {
  return (
    <>
      <p
        className={`break-words whitespace-pre-wrap ${large ? "text-[17px] leading-8" : "text-sm leading-6"}`}
      >
        {message.body}
      </p>
      {message.linkUrl && message.linkLabel && (
        <a
          href={message.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`${secondaryButton} mt-5 ${large ? "min-h-11 px-4 !text-[15px]" : ""}`}
        >
          {message.linkLabel} <Icon name="arrow" className="size-4" />
        </a>
      )}
    </>
  );
}

/** The big window clients see on their dashboard. Admins see the same one as preview. */
export function MessageDialogContent({
  message,
  titleId,
  position,
  footer,
}: {
  message: MessageView;
  titleId: string;
  /** e.g. "1 von 2" when several are waiting. */
  position?: string;
  footer: ReactNode;
}) {
  return (
    <div className="flex max-h-[84dvh] flex-col sm:max-h-[80dvh]">
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-6 sm:px-12 sm:pt-11 sm:pb-8">
        <div className="flex items-center gap-3">
          <span className="bg-subtle flex size-11 shrink-0 items-center justify-center rounded-xl">
            <LogoMark className="h-6 w-auto" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{MESSAGE_SENDER}</p>
            <p className="text-muted text-[13px]">
              {[formatDate(message.createdAt), position].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <h2
          id={titleId}
          className="mt-6 text-[26px] leading-8 font-semibold tracking-[-0.025em] text-balance break-words sm:mt-8 sm:text-4xl sm:leading-[2.75rem]"
        >
          {message.title}
        </h2>
        <div className="mt-4 sm:mt-5">
          <MessageBody message={message} large />
        </div>
      </div>
      <div className="border-line border-t px-6 py-4 sm:px-12 sm:py-6">{footer}</div>
    </div>
  );
}
