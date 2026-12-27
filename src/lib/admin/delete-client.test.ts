import { describe, expect, it } from "vitest";
import { deleteClient, type ClientMember, type DeleteClientDeps } from "./delete-client";

function makeDeps(members: ClientMember[] = [], failOn?: "deleteUser" | "deleteLeads") {
  const calls: string[] = [];
  const deps: DeleteClientDeps = {
    async findClient(id) {
      return id === "c1" ? { slug: "demo-abdichtung" } : null;
    },
    async listMembers() {
      return members;
    },
    async deleteUser(id) {
      if (failOn === "deleteUser") throw new Error("boom");
      calls.push(`deleteUser:${id}`);
    },
    async detachAdmin(id) {
      calls.push(`detachAdmin:${id}`);
    },
    async deleteLeads(id) {
      if (failOn === "deleteLeads") throw new Error("boom");
      calls.push(`deleteLeads:${id}`);
    },
    async deleteChatFiles(id) {
      calls.push(`deleteChatFiles:${id}`);
    },
    async deleteClientRow(id) {
      calls.push(`deleteClient:${id}`);
    },
  };
  return { deps, calls };
}

const input = { clientId: "c1", confirmation: "demo-abdichtung", currentUserId: "me" };

describe("deleteClient", () => {
  it("removes logins, then leads, then the client", async () => {
    const { deps, calls } = makeDeps([
      { id: "u1", role: "client" },
      { id: "u2", role: "client" },
    ]);
    expect(await deleteClient(deps, input)).toEqual({ ok: true, removedUsers: 2 });
    expect(calls).toEqual([
      "deleteUser:u1",
      "deleteUser:u2",
      "deleteLeads:c1",
      "deleteChatFiles:c1",
      "deleteClient:c1",
    ]);
  });

  it("requires the exact identifier as confirmation", async () => {
    const { deps, calls } = makeDeps();
    expect(await deleteClient(deps, { ...input, confirmation: "demo" })).toEqual({
      ok: false,
      reason: "confirm",
    });
    expect(calls).toEqual([]);
  });

  it("accepts surrounding whitespace in the confirmation", async () => {
    const { deps } = makeDeps();
    expect((await deleteClient(deps, { ...input, confirmation: " demo-abdichtung " })).ok).toBe(true);
  });

  it("reports an unknown client", async () => {
    const { deps } = makeDeps();
    expect(await deleteClient(deps, { ...input, clientId: "nope" })).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("only unlinks admins and never deletes their login", async () => {
    const { deps, calls } = makeDeps([
      { id: "a1", role: "admin" },
      { id: "u1", role: "client" },
    ]);
    expect(await deleteClient(deps, input)).toEqual({ ok: true, removedUsers: 1 });
    expect(calls).toContain("detachAdmin:a1");
    expect(calls).not.toContain("deleteUser:a1");
  });

  it("stops before touching data when a login cannot be removed", async () => {
    const { deps, calls } = makeDeps([{ id: "u1", role: "client" }], "deleteUser");
    expect(await deleteClient(deps, input)).toEqual({ ok: false, reason: "failed", step: "users" });
    expect(calls).toEqual([]);
  });

  it("keeps the client row when deleting leads fails", async () => {
    const { deps, calls } = makeDeps([], "deleteLeads");
    expect(await deleteClient(deps, input)).toEqual({ ok: false, reason: "failed", step: "leads" });
    expect(calls).not.toContain("deleteClient:c1");
  });
});
