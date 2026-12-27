import { Suspense } from "react";
import { TodayClient } from "@/components/TodayClient";

export default function TodayPage() {
  return (
    <Suspense>
      <TodayClient />
    </Suspense>
  );
}
