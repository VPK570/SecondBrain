"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCapture } from "@/components/layout/shell-context";
import { onLaunchIntent } from "@/lib/native";
import { launchMove } from "@/lib/native/launch";
import { setupStep } from "./setupProgress";

/** A widget or a notification has this long to say what it wants before the first-run guide opens. */
const GUIDE_AFTER_MS = 1200;

/** Opens what the app was started for, and the guide the first time. */
export function useLaunches() {
  const router = useRouter();
  const capture = useCapture();
  const go = useRef<(path: string | undefined) => void>(() => {});
  go.current = (path) => {
    const move = launchMove(path, window.location.pathname);
    if (move.do === "capture") capture.open();
    else if (move.do === "push") router.push(move.path);
  };

  useEffect(() => {
    // Someone who tapped a reminder wants that task. The guide can wait for the next start.
    const guide = setTimeout(() => {
      if (setupStep() !== "done") go.current("/settings/phone");
    }, GUIDE_AFTER_MS);
    const off = onLaunchIntent((launch) => {
      clearTimeout(guide);
      go.current(launch.path);
    });
    return () => {
      clearTimeout(guide);
      off();
    };
  }, []);
}
