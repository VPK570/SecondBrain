import { Suspense } from "react";
import { Mon } from "@/components/retro/Mon";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <>
      <div aria-hidden="true" className="flex items-end gap-2">
        <Mon name="tikk" size={64} />
        <Mon name="tock" size={64} />
        <Mon name="potto1" size={64} />
        <Mon name="scribb" size={64} />
      </div>
      <h1 className="mt-5 font-title text-[56px] leading-none">Second Brain</h1>
      <p className="mb-8 mt-3 text-body-lg text-dim">Your tasks, calendar, habits and notes in one place.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </>
  );
}
