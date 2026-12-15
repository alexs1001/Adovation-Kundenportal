import { handleLeadSubmission } from "@/lib/leads/ingest";
import { createIngestDeps } from "@/lib/leads/ingest-deps";

export async function POST(request: Request) {
  try {
    return await handleLeadSubmission(request, createIngestDeps());
  } catch (error) {
    // No request data in the log: it may contain contact details.
    console.error(
      JSON.stringify({
        event: "lead_ingest_error",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json(
      { error: "internal_error" },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}
