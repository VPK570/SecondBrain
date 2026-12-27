import { Suspense } from "react";
import { NotesClient } from "@/components/NotesClient";

/** /notes?id=… opens that note. */
export default function NotesPage() {
  return (
    <Suspense>
      <NotesClient />
    </Suspense>
  );
}
