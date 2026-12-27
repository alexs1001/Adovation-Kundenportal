import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isImage } from "@/lib/chat/chat";
import { downloadChatFile } from "@/lib/chat/files";
import { chatSession } from "@/lib/chat/http";
import { createClient } from "@/lib/supabase/server";

const notFound = () => NextResponse.json({ error: "Datei nicht gefunden." }, { status: 404 });

/** File of a message. RLS decides whether the user finds the message at all. */
export async function GET(request: NextRequest, { params }: RouteContext<"/chat/files/[messageId]">) {
  const session = await chatSession(request);
  if (session instanceof NextResponse) return session;
  const id = z.uuid().safeParse((await params).messageId);
  if (!id.success) return notFound();

  const supabase = await createClient();
  const { data: m } = await supabase
    .from("chat_messages")
    .select("channel_id, file_key, file_name, file_type")
    .eq("id", id.data)
    .maybeSingle();
  if (!m?.file_key || !m.file_name || !m.file_type) return notFound();

  let file: Blob;
  try {
    file = await downloadChatFile(m.channel_id, m.file_key);
  } catch (error) {
    console.error(JSON.stringify({ event: "chat_download_failed", error: String(error).slice(0, 200) }));
    return notFound();
  }
  return new NextResponse(file, {
    headers: {
      "content-type": m.file_type,
      // Only pictures are shown inside the portal, everything else is saved.
      "content-disposition": `${isImage(m.file_type) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(m.file_name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
