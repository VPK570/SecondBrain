"use client";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex items-center justify-center min-h-[50vh] px-margin-mobile md:px-margin-desktop">
      <div className="surface-1 rounded-lg p-lg text-center max-w-md">
        <p className="font-headline-md text-headline-md text-foreground mb-sm">
          Something went wrong
        </p>
        <p className="font-body-md text-body-md text-muted-foreground mb-md">
          {error.message || "An unexpected error occurred."}
        </p>
        <button
          onClick={reset}
          className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98]"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
