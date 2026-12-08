"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  DEFAULT_GAME_TEXTS,
  GAME_TEXT_FIELDS,
  fetchGameTexts,
  type GameTexts,
} from "@/lib/gameTexts";

/** Záložka Texty (jen editor): intro s Gutenbergem a závěrečná obrazovka. */
export default function TextsTab() {
  const [texts, setTexts] = useState<GameTexts | null>(null);
  const [saved, setSaved] = useState<GameTexts | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetchGameTexts().then((t) => {
      setTexts(t);
      setSaved(t);
    });
  }, []);

  if (!texts || !saved) {
    return <p className="text-white/50 animate-pulse">Načítám texty…</p>;
  }

  const changed = GAME_TEXT_FIELDS.some((f) => texts[f.key] !== saved[f.key]);

  const handleSave = async () => {
    const empty = GAME_TEXT_FIELDS.find((f) => !texts[f.key]?.trim());
    if (empty) {
      setMsg(`Chyba: pole „${empty.label}“ je prázdné.`);
      return;
    }
    setSaving(true);
    setMsg("");
    const rows = GAME_TEXT_FIELDS.map((f) => ({
      key: f.key,
      value: texts[f.key].trim(),
      updated_at: new Date().toISOString(),
    }));
    const { error } = await supabase.from("game_texts").upsert(rows);
    setSaving(false);
    if (error) {
      setMsg("Chyba: " + error.message);
      return;
    }
    setSaved({ ...texts });
    setMsg("Uloženo ✓");
    setTimeout(() => setMsg(""), 3000);
  };

  const label = (text: string) => (
    <label className="text-white/50 text-xs uppercase tracking-wider">{text}</label>
  );

  const field = (f: (typeof GAME_TEXT_FIELDS)[number]) => (
    <div key={f.key} className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        {label(f.label)}
        {texts[f.key] !== DEFAULT_GAME_TEXTS[f.key] && (
          <button
            onClick={() => setTexts({ ...texts, [f.key]: DEFAULT_GAME_TEXTS[f.key] })}
            className="text-white/30 hover:text-white/70 text-xs"
            title="Vrátit původní text z aplikace"
          >
            původní text
          </button>
        )}
      </div>
      {f.multiline ? (
        <textarea
          value={texts[f.key] ?? ""}
          onChange={(e) => setTexts({ ...texts, [f.key]: e.target.value })}
          rows={3}
          className="bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-white resize-y outline-none focus:border-white/50"
        />
      ) : (
        <input
          value={texts[f.key] ?? ""}
          onChange={(e) => setTexts({ ...texts, [f.key]: e.target.value })}
          className="bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-white outline-none focus:border-white/50"
        />
      )}
    </div>
  );

  const introFields = GAME_TEXT_FIELDS.filter((f) => f.key.startsWith("intro_"));
  const endFields = GAME_TEXT_FIELDS.filter((f) => f.key.startsWith("end_"));

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="font-bold text-lg">Intro – Gutenberg se představuje</h2>
        <p className="text-white/40 text-xs leading-relaxed">
          Hráč uvidí tyto texty postupně hned po spuštění hry, každý na vlastní obrazovce.
          Obrázky a pozadí jednotlivých obrazovek se nemění.
        </p>
        {introFields.map(field)}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-bold text-lg">Konec hry</h2>
        <p className="text-white/40 text-xs leading-relaxed">
          Obrazovka po poslední otázce. Pod textem se ukáže celkový počet bodů a tlačítka.
        </p>
        {endFields.map(field)}
      </section>

      {msg && (
        <p className={msg.startsWith("Chyba") ? "text-red-400 text-sm" : "text-green-400 text-sm"}>
          {msg}
        </p>
      )}
      <div className="flex gap-3 sticky bottom-0 bg-gray-950/90 backdrop-blur py-3">
        <button
          onClick={handleSave}
          disabled={saving || !changed}
          className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:bg-white/10 disabled:text-white/30 rounded-xl py-2 font-bold"
        >
          {saving ? "Ukládám…" : changed ? "Uložit texty" : "Vše uloženo"}
        </button>
        {changed && (
          <button onClick={() => setTexts({ ...saved })} className="flex-1 bg-white/10 rounded-xl py-2">
            Zahodit změny
          </button>
        )}
      </div>
    </div>
  );
}
