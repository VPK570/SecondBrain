import { Suspense } from "react";
import { CalendarClient } from "@/components/CalendarClient";

export default function CalendarPage() {
  return (
    <Suspense>
      <CalendarClient />
    </Suspense>
  );
}
