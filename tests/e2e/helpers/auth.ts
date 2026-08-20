import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: ".env.local" });

interface StorageState {
  cookies: Array<{
    name: string;
    value: string;
    domain: string;
    path: string;
    httpOnly: boolean;
    secure: boolean;
    sameSite: "Strict" | "Lax" | "None";
  }>;
  origins: Array<{
    origin: string;
    localStorage: Array<{ name: string; value: string }>;
  }>;
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const TEST_EMAIL = "e2e-test@secondbrain.test";
const TEST_PASSWORD = "E2ETestPassword123!";

function getProjectRef(): string {
  const url = new URL(SUPABASE_URL);
  return url.hostname.split(".")[0];
}

function base64urlEncode(str: string): string {
  return Buffer.from(str)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function getAuthStorageState(): Promise<StorageState> {
  if (!SERVICE_ROLE_KEY) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is required for E2E tests. " +
      "Add it to .env.local (not NEXT_PUBLIC_ prefixed)."
    );
  }

  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // Check if test user exists
  const { data: existingUsers } = await adminClient.auth.admin.listUsers();
  const testUser = existingUsers?.users?.find((u) => u.email === TEST_EMAIL);

  if (!testUser) {
    // Create test user with confirmed email (no email verification needed)
    const { error: createError } = await adminClient.auth.admin.createUser({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      email_confirm: true,
    });
    if (createError) {
      throw new Error(`Failed to create test user: ${createError.message}`);
    }
    console.log(`Created E2E test user: ${TEST_EMAIL}`);
  } else {
    console.log(`E2E test user already exists: ${TEST_EMAIL}`);
  }

  // Sign in with anon key (matches production client behavior)
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: sessionData, error: signInError } =
    await userClient.auth.signInWithPassword({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    });

  if (signInError || !sessionData.session) {
    throw new Error(`Failed to sign in test user: ${signInError?.message}`);
  }

  const session = sessionData.session;
  const projectRef = getProjectRef();

  // Construct session JSON matching @supabase/ssr format
  const sessionJson = JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    expires_in: session.expires_in,
    token_type: session.token_type,
  });

  // Encode as base64url with base64- prefix (matches @supabase/ssr cookie format)
  const cookieValue = `base64-${base64urlEncode(sessionJson)}`;

  const storageState: StorageState = {
    cookies: [
      {
        name: `sb-${projectRef}-auth-token`,
        value: cookieValue,
        domain: "localhost",
        path: "/",
        httpOnly: false,
        secure: false,
        sameSite: "Lax" as const,
      },
    ],
    origins: [],
  };

  return storageState;
}
