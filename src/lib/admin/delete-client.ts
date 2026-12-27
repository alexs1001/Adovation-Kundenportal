/**
 * Removes a client completely: its portal logins, leads (with history), chat,
 * landing page keys and the client row itself.
 *
 * Order matters. Logins go first so nobody keeps access to a half-deleted
 * client; if removing a login fails, nothing else is touched. Leads must go
 * before the client row because leads.client_id has no cascade (on purpose:
 * deleting a client by accident through SQL should fail loudly).
 */

export interface ClientMember {
  id: string;
  role: "admin" | "client";
}

export interface DeleteClientDeps {
  findClient(id: string): Promise<{ slug: string } | null>;
  listMembers(clientId: string): Promise<ClientMember[]>;
  /** Deletes the auth user; the profile goes with it (cascade). */
  deleteUser(userId: string): Promise<void>;
  /** Admins keep their login and only lose the link to this client. */
  detachAdmin(userId: string): Promise<void>;
  deleteLeads(clientId: string): Promise<void>;
  /** Files of the chat lie outside the database and do not cascade. */
  deleteChatFiles(clientId: string): Promise<void>;
  /** api_keys and the chat cascade with the client row. */
  deleteClientRow(clientId: string): Promise<void>;
}

export type DeleteClientResult =
  | { ok: true; removedUsers: number }
  | { ok: false; reason: "not_found" | "confirm" }
  | { ok: false; reason: "failed"; step: "members" | "users" | "leads" | "chat" | "client" };

export async function deleteClient(
  deps: DeleteClientDeps,
  input: { clientId: string; confirmation: string; currentUserId: string },
): Promise<DeleteClientResult> {
  const client = await deps.findClient(input.clientId);
  if (!client) return { ok: false, reason: "not_found" };
  if (input.confirmation.trim() !== client.slug) return { ok: false, reason: "confirm" };

  let step: "members" | "users" | "leads" | "chat" | "client" = "members";
  try {
    const members = await deps.listMembers(input.clientId);
    step = "users";
    let removedUsers = 0;
    for (const m of members) {
      // Never delete the admin who is doing this (or any admin): only unlink.
      if (m.role === "admin" || m.id === input.currentUserId) {
        await deps.detachAdmin(m.id);
      } else {
        await deps.deleteUser(m.id);
        removedUsers++;
      }
    }
    step = "leads";
    await deps.deleteLeads(input.clientId);
    step = "chat";
    await deps.deleteChatFiles(input.clientId);
    step = "client";
    await deps.deleteClientRow(input.clientId);
    return { ok: true, removedUsers };
  } catch {
    return { ok: false, reason: "failed", step };
  }
}
