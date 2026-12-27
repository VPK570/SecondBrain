import { Suspense } from "react";
import { TodayClient } from "@/components/TodayClient";

export default function HomePage() {
  return (
    <Suspense>
      <TodayClient />
    </Suspense>
  );
}
