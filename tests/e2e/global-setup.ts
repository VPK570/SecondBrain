import { mkdirSync, writeFileSync } from "fs";
import { dirname } from "path";
import { getAuthStorageState } from "./helpers/auth";

const AUTH_FILE = "tests/.auth/user.json";

export default async function globalSetup() {
  mkdirSync(dirname(AUTH_FILE), { recursive: true });

  const storageState = await getAuthStorageState();
  writeFileSync(AUTH_FILE, JSON.stringify(storageState, null, 2));

  console.log(`Auth state saved to ${AUTH_FILE}`);
}
