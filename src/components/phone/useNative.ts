"use client";

import { useSyncExternalStore } from "react";
import { isNative } from "@/lib/native";

const never = () => () => {};

/** True in the Android app. False while the page is being put together, so server and phone agree. */
export const useNative = () => useSyncExternalStore(never, isNative, () => false);
