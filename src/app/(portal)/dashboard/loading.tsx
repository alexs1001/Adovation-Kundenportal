import { HeaderSkeleton } from "@/components/skeletons";
import { surface } from "@/components/ui";
import { AttentionSkeleton, FiguresSkeleton } from "./skeletons";

/** Same order as the page: the waiting leads come first. */
export default function Loading() {
  return (
    <div role="status" className="animate-fade @container space-y-7 [animation-delay:120ms]">
      <span className="sr-only">Wird geladen</span>
      <HeaderSkeleton />
      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-3 @4xl:gap-5">
        <div className="@4xl:col-span-2">
          <AttentionSkeleton />
        </div>
        <div className={`${surface} flex flex-col p-5 sm:p-6`}>
          <div className="skeleton h-4 w-24" />
          <FiguresSkeleton />
        </div>
      </div>
    </div>
  );
}
