import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { FILE_MAX } from "./chat";

/**
 * Files of the chat in a private storage bucket. Browsers never talk to the storage:
 * uploads and downloads go through the portal, which checks the access first.
 */
const BUCKET = "chat-files";
const pathOf = (channelId: string, key: string) => `${channelId}/${key}`;

export async function uploadChatFile(channelId: string, key: string, type: string, bytes: Uint8Array) {
  const storage = createAdminClient().storage;
  const upload = () => storage.from(BUCKET).upload(pathOf(channelId, key), bytes, { contentType: type });
  let { error } = await upload();
  if (error && /bucket not found/i.test(error.message)) {
    // First file ever. Two at the same time: the second one finds the bucket.
    await storage.createBucket(BUCKET, { public: false, fileSizeLimit: FILE_MAX });
    ({ error } = await upload());
  }
  if (error) throw error;
}

export async function downloadChatFile(channelId: string, key: string): Promise<Blob> {
  const { data, error } = await createAdminClient().storage.from(BUCKET).download(pathOf(channelId, key));
  if (error) throw error;
  return data;
}

export async function removeChatFiles(files: { channelId: string; key: string }[]) {
  const storage = createAdminClient().storage;
  for (let i = 0; i < files.length; i += 500) {
    const { error } = await storage
      .from(BUCKET)
      .remove(files.slice(i, i + 500).map((f) => pathOf(f.channelId, f.key)));
    if (error) throw error;
  }
}
