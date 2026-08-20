export default function DashboardLoading() {
  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      <div className="animate-pulse space-y-lg">
        <div className="h-8 w-48 bg-surface-container-high rounded" />
        <div className="h-4 w-32 bg-surface-container-high rounded" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter mt-lg">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-1 rounded-lg p-md h-32" />
          ))}
        </div>
      </div>
    </div>
  );
}
