import { Skeleton } from "@/components/ui/skeleton";

export default function LocaleLoading() {
  return (
    <div
      className="mx-auto max-w-6xl space-y-6 p-6"
      role="status"
      aria-busy="true"
      aria-label="Loading CARE-SENSE AI workspace"
    >
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
