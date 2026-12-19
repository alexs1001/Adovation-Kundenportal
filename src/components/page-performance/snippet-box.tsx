import { CopyButton } from "@/components/copy-button";
import { snippetFor } from "@/lib/tracking/sites";

/** The script tag a landing page needs, ready to copy. */
export function SnippetBox({ appUrl, siteId }: { appUrl: string; siteId: string }) {
  const snippet = snippetFor(appUrl, siteId);
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-zinc-50 p-3 sm:flex-row sm:items-center">
      <code className="block min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-5 whitespace-pre text-zinc-800">
        {snippet}
      </code>
      <CopyButton text={snippet} />
    </div>
  );
}
