import { HeaderSkeleton } from "@/components/skeletons";
import { AttentionSkeleton, ChartSkeleton, OverviewSkeleton } from "./skeletons";

/** Same order as the page: on phones the waiting leads come first. */
export default function Loading() {
  return (
    <div role="status" className="animate-fade @container space-y-7 [animation-delay:120ms]">
      <span className="sr-only">Wird geladen</span>
      <HeaderSkeleton actions />
      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-3 @4xl:gap-5">
        <div className="@4xl:col-start-3 @4xl:row-start-2">
          <AttentionSkeleton />
        </div>
        <div className="@max-4xl:mt-3 @4xl:col-span-3 @4xl:row-start-1">
          <div className="mb-3 h-9" />
          <OverviewSkeleton />
        </div>
        <div className="@4xl:col-span-2 @4xl:row-start-2">
          <ChartSkeleton />
        </div>
      </div>
    </div>
  );
}
