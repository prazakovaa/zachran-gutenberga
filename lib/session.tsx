"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type SessionData = {
  mode: "solo" | "group";
  groupId?: string;
  /** Tajný klíč skupiny – bez něj databáze nepřijme odpověď za skupinu. */
  groupSecret?: string;
  groupName?: string;
  classId?: string | null;
  className?: string | null;
  questionOrder?: string[];
  currentQuestionIndex?: number;
};

type SessionCtx = {
  session: SessionData | null;
  /** false jen při vykreslení na serveru / před hydratací – pak ještě nevíme, jestli hra běží. */
  loaded: boolean;
  setSession: (s: SessionData) => void;
  clearSession: () => void;
  advanceQuestion: () => void;
};

const Ctx = createContext<SessionCtx | null>(null);
const KEY = "zg_session";

// ─── Úložiště v sessionStorage s odběrem změn ────────────────────────────────
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: SessionData | null } = { raw: null, value: null };

function readSession(): SessionData | null {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (raw === cache.raw) return cache.value;
  let value: SessionData | null = null;
  try {
    value = raw ? (JSON.parse(raw) as SessionData) : null;
  } catch {
    value = null;
  }
  cache = { raw, value };
  return value;
}

function writeSession(s: SessionData | null) {
  try {
    if (s) sessionStorage.setItem(KEY, JSON.stringify(s));
    else sessionStorage.removeItem(KEY);
  } catch {
    // soukromý režim / plné úložiště – hra poběží jen do zavření stránky
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(subscribe, readSession, () => null);
  const loaded = useSyncExternalStore(subscribe, () => true, () => false);

  const setSession = useCallback((s: SessionData) => writeSession(s), []);
  const clearSession = useCallback(() => writeSession(null), []);
  const advanceQuestion = useCallback(() => {
    const prev = readSession();
    if (!prev) return;
    writeSession({ ...prev, currentQuestionIndex: (prev.currentQuestionIndex ?? 0) + 1 });
  }, []);

  const value = useMemo(
    () => ({ session, loaded, setSession, clearSession, advanceQuestion }),
    [session, loaded, setSession, clearSession, advanceQuestion]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
