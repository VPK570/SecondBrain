import { Suspense } from "react";
import { PhoneSetup } from "@/components/phone/PhoneSetup";

export default function PhoneSetupPage() {
  return (
    <Suspense>
      <PhoneSetup />
    </Suspense>
  );
}
