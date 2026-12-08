"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { SLIDES } from "@/app/intro/slides";

/** Texty hry, které upravuje editor v adminu (záložka Texty). */
export type GameTextKey = `intro_${number}` | "end_title" | "end_text";
export type GameTexts = Record<string, string>;

/** Výchozí texty – použijí se, když v databázi nic není nebo nejde načíst. */
export const DEFAULT_GAME_TEXTS: GameTexts = {
  ...Object.fromEntries(SLIDES.map((s) => [`intro_${s.id}`, s.text])),
  end_title: "Gratulujeme!",
  end_text: "Pomohl jsi Gutenbergovi poznat celou knihovnu. Výborná práce!",
};

/** Popisky polí v adminu, v pořadí, v jakém je hráč uvidí. */
export const GAME_TEXT_FIELDS: { key: GameTextKey; label: string; multiline: boolean }[] = [
  ...SLIDES.map((s, i) => ({
    key: `intro_${s.id}` as GameTextKey,
    label: `Intro ${i + 1}/${SLIDES.length}${
      s.art?.some((a) => a.src === "hidden.svg") ? " (Gutenberg ještě schovaný)" : ""
    }`,
    multiline: true,
  })),
  { key: "end_title", label: "Konec – nadpis", multiline: false },
  { key: "end_text", label: "Konec – text", multiline: true },
];

/** Načte texty z databáze. Prázdná nebo chybějící hodnota → výchozí text. */
export async function fetchGameTexts(): Promise<GameTexts> {
  const { data, error } = await supabase.from("game_texts").select("key, value");
  if (error || !data) return { ...DEFAULT_GAME_TEXTS };
  const texts = { ...DEFAULT_GAME_TEXTS };
  for (const row of data) {
    if (row.value?.trim()) texts[row.key] = row.value;
  }
  return texts;
}

/** Texty hry pro stránky hráče. `loaded` = už víme, co ukázat. */
export function useGameTexts(timeoutMs = 4000) {
  const [state, setState] = useState<{ texts: GameTexts; loaded: boolean }>({
    texts: DEFAULT_GAME_TEXTS,
    loaded: false,
  });

  useEffect(() => {
    let active = true;
    // Když databáze dlouho neodpovídá, ukážeme výchozí texty, ať hra nestojí.
    const timer = setTimeout(() => {
      if (active) setState((s) => (s.loaded ? s : { ...s, loaded: true }));
    }, timeoutMs);
    fetchGameTexts().then((texts) => {
      // Pokud už běží výchozí texty (databáze byla pomalá), neměníme je
      // uprostřed čtení.
      if (active) setState((s) => (s.loaded ? s : { texts, loaded: true }));
    });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [timeoutMs]);

  return state;
}
