import { Suspense } from "react";
import { ShareClient } from "./ShareClient";

/** Opened by the phone's share menu: /share?title=…&text=…&url=… */
export default function SharePage() {
  return (
    <Suspense>
      <ShareClient />
    </Suspense>
  );
}
