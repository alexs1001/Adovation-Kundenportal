import { PageHeader } from "@/components/ui";
import { requireSession } from "@/lib/auth";
import { pageTitle } from "@/lib/brand";
import { filtersToHref } from "@/lib/leads/filter-href";
import { getBoard, listClients, parseLeadFilters } from "@/lib/leads/queries";
import { LeadFilters } from "../lead-filters";
import { ViewSwitch } from "../view-switch";
import { PipelineBoard } from "./pipeline-board";

export const metadata = { title: pageTitle("Board") };

export default async function BoardPage({ searchParams }: PageProps<"/leads/board">) {
  const session = await requireSession();
  const admin = session.profile.role === "admin";
  const filters = parseLeadFilters(await searchParams);

  const clients = admin ? await listClients() : [];
  const clientNames = new Map(clients.map((c) => [c.id, c.name]));
  const board = await getBoard(filters, { admin, clientNames });
  const boardHref = filtersToHref(filters, 1, "board");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leads"
        subtitle={
          <>
            <span className="lg:hidden">Karte halten und ziehen oder Pfeile antippen.</span>
            <span className="max-lg:hidden">Ziehen Sie eine Karte dorthin, wo der Lead gerade steht.</span>
          </>
        }
        actions={<ViewSwitch filters={filters} view="board" />}
      />
      <LeadFilters
        key={boardHref.replace(/([?&])q=[^&]*/, "$1")}
        initial={filters}
        admin={admin}
        clients={clients}
        view="board"
      />
      {/* Own box: its fixed bars must not get the margins of space-y. */}
      <div>
        <PipelineBoard board={board} filters={filters} />
      </div>
    </div>
  );
}
