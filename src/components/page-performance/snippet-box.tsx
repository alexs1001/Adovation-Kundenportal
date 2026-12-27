import { CopyButton } from "@/components/copy-button";
import { snippetFor } from "@/lib/tracking/sites";

/** The script tag a landing page needs, ready to copy. */
export function SnippetBox({ appUrl, siteId }: { appUrl: string; siteId: string }) {
  const snippet = snippetFor(appUrl, siteId);
  return (
    <div className="bg-subtle flex flex-col gap-2 rounded-xl p-3 sm:flex-row sm:items-center">
      <code
        tabIndex={0}
        className="text-ink block min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-5 whitespace-pre"
      >
        {snippet}
      </code>
      <CopyButton text={snippet} />
    </div>
  );
}
