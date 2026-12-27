"use client";

import useSWR, { mutate } from "swr";
import { getPhoneStatus, type PhoneStatus } from "@/lib/native";

const KEY = "phoneStatus";

/** Which of Android's switches are on. Looks again when you come back from its settings. Null until known. */
export function usePhoneStatus(): PhoneStatus | null {
  const { data } = useSWR<PhoneStatus | null>(KEY, getPhoneStatus, {
    revalidateOnFocus: true,
    dedupingInterval: 300,
    focusThrottleInterval: 300,
  });
  return data ?? null;
}

/** Look again now, after a question that didn't leave the app. */
export const checkPhoneStatus = () => mutate(KEY);
