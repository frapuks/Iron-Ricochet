"use client";

import { useSyncExternalStore } from "react";
import { detectPushSupport, readPushEnv, type PushSupport } from "./push-support";

const noSubscription = () => () => {};

/** Null on the server and during hydration, then what this browser supports. */
export function usePushSupport(): PushSupport | null {
  return useSyncExternalStore(
    noSubscription,
    () => detectPushSupport(readPushEnv()),
    () => null,
  );
}
