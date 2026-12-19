import { handleTrack, handleTrackPreflight } from "@/lib/tracking/track";
import { createTrackDeps } from "@/lib/tracking/track-deps";

function failed(error: unknown) {
  // No request data in the log.
  console.error(
    JSON.stringify({
      event: "track_error",
      error: error instanceof Error ? error.message : String(error),
    }),
  );
  return new Response(null, { status: 500, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    return await handleTrack(request, createTrackDeps());
  } catch (error) {
    return failed(error);
  }
}

export async function OPTIONS(request: Request) {
  try {
    return await handleTrackPreflight(request, createTrackDeps());
  } catch (error) {
    return failed(error);
  }
}
