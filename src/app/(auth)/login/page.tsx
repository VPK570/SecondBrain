import { Suspense } from "react";
import { Brain } from "lucide-react";
import LoginForm from "./LoginForm";

export default function LoginPage() {
  return (
    <div className="surface-1 rounded-lg p-lg">
      <div className="flex flex-col items-center text-center mb-lg">
        <div className="w-12 h-12 rounded-full bg-primary-container flex items-center justify-center text-on-primary-container mb-md">
          <Brain className="w-6 h-6" />
        </div>
        <h1 className="font-headline-lg text-headline-lg text-foreground font-semibold tracking-tight">
          Second Brain
        </h1>
        <p className="font-body-md text-body-md text-muted-foreground mt-xs">
          Sign in to your productivity system
        </p>
      </div>

      <Suspense fallback={<div className="text-center text-muted-foreground py-md">Loading...</div>}>
        <LoginForm />
      </Suspense>

      <p className="font-label-md text-label-md text-muted-foreground text-center mt-lg">
        By continuing, you agree to our Terms of Service.
      </p>
    </div>
  );
}
