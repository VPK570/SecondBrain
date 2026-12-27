import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-5 py-10 text-ink">
      <div className="w-full max-w-[420px]">{children}</div>
    </main>
  );
}
