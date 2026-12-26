import { HeaderSkeleton } from "@/components/skeletons";
import { ChartSkeleton, ListSkeleton, OverviewSkeleton } from "./skeletons";

export default function Loading() {
  return (
    <div role="status" className="animate-fade @container space-y-7 [animation-delay:120ms]">
      <span className="sr-only">Wird geladen</span>
      <HeaderSkeleton actions />
      <OverviewSkeleton />
      <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-3">
        <div className="@4xl:col-span-2">
          <ChartSkeleton />
        </div>
        <ListSkeleton />
      </div>
    </div>
  );
}
