"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** Adresa webu (např. https://zachrangutenberga.cz); na serveru prázdný řetězec. */
export function useOrigin(): string {
  return useSyncExternalStore(noop, () => window.location.origin, () => "");
}
