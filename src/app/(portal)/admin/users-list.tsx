import { formatDate } from "@/lib/format";
import type { PortalUser } from "@/lib/admin-queries";
import { removeUserAction } from "./actions";

const REMOVE_NOTICES: Record<string, string> = {
  geschuetzt: "Dieser Zugang gehört dem Inhaber und kann nicht entfernt werden.",
  fehler: "Der Zugang konnte nicht entfernt werden. Bitte später erneut versuchen.",
};

export function UsersList({
  users,
  back,
  currentUserId,
  notice,
}: {
  users: PortalUser[];
  back: string;
  currentUserId: string;
  /** Outcome of a removal (`?zugang=` in the URL). */
  notice?: string | string[];
}) {
  const noticeText = typeof notice === "string" ? REMOVE_NOTICES[notice] : undefined;
  return (
    <>
      {noticeText && (
        <p role="alert" className="mb-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {noticeText}
        </p>
      )}
      <UserRows users={users} back={back} currentUserId={currentUserId} />
    </>
  );
}

function UserRows({
  users,
  back,
  currentUserId,
}: {
  users: PortalUser[];
  back: string;
  currentUserId: string;
}) {
  if (users.length === 0) {
    return <p className="text-muted rounded-2xl bg-zinc-50 px-4 py-3 text-sm">Noch niemand eingeladen.</p>;
  }
  return (
    <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl bg-zinc-50">
      {users.map((u) => (
        <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-sm font-semibold text-zinc-600"
          >
            {(u.fullName || u.email || "?").charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {u.fullName || u.email}
              {u.id === currentUserId && <span className="text-muted font-normal"> (Sie)</span>}
            </p>
            <p className="text-muted truncate text-xs">
              {u.fullName ? `${u.email} · ` : ""}
              {u.invitedPending
                ? "Einladung verschickt, noch nicht angemeldet"
                : u.lastSignIn
                  ? `Zuletzt angemeldet am ${formatDate(u.lastSignIn)}`
                  : "Noch nie angemeldet"}
            </p>
          </div>
          {u.isProtected ? (
            <span className="text-muted text-xs" title="Dieser Zugang kann nicht entfernt werden.">
              Inhaber, geschützt
            </span>
          ) : (
            u.id !== currentUserId && (
              <form action={removeUserAction}>
                <input type="hidden" name="userId" value={u.id} />
                <input type="hidden" name="back" value={back} />
                <button type="submit" className="text-muted text-xs hover:text-red-600">
                  Zugang entfernen
                </button>
              </form>
            )
          )}
        </li>
      ))}
    </ul>
  );
}
