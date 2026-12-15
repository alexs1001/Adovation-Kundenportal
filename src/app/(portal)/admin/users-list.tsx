import { formatDate } from "@/lib/format";
import type { PortalUser } from "@/lib/admin-queries";
import { removeUserAction } from "./actions";

export function UsersList({
  users,
  back,
  currentUserId,
}: {
  users: PortalUser[];
  back: string;
  currentUserId: string;
}) {
  if (users.length === 0) return <p className="text-muted text-sm">Noch keine Zugänge.</p>;
  return (
    <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-100">
      {users.map((u) => (
        <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{u.fullName || u.email}</p>
            <p className="text-muted truncate text-xs">
              {u.fullName ? `${u.email} · ` : ""}
              {u.invitedPending
                ? "Einladung offen"
                : u.lastSignIn
                  ? `Zuletzt angemeldet ${formatDate(u.lastSignIn)}`
                  : "Noch nie angemeldet"}
            </p>
          </div>
          {u.id !== currentUserId && (
            <form action={removeUserAction}>
              <input type="hidden" name="userId" value={u.id} />
              <input type="hidden" name="back" value={back} />
              <button type="submit" className="text-muted text-xs hover:text-red-600">
                Zugang entfernen
              </button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
