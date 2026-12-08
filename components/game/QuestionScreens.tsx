"use client";

// Obrazovky stanoviště tak, jak je vidí hráč. Používá je hra
// (app/story/questions/[qrcode]) i náhled pro knihovnice (app/admin/nahled),
// takže náhled vypadá vždycky přesně jako skutečná hra.

import type { ReactNode } from "react";
import MobileContainer from "@/components/layout/MobileContainer";
import BottomNav from "@/components/layout/BottomNav";
import type { Database } from "@/types/database";

/** Otázka bez správných odpovědí – tak, jak ji dostane hráč. */
export type PlayerQuestion = Omit<
  Database["public"]["Tables"]["questions"]["Row"],
  "correct_answer" | "correct_answer_2"
>;

export const MAX_ATTEMPTS = 3;

/** Kolik bodů hráč dostane při dalším pokusu (stejný výpočet jako v databázi). */
export function pointsForAttempt(maxPoints: number | null, attempts: number): number {
  const max = maxPoints ?? 0;
  return Math.max(1, max - attempts * Math.floor(max / MAX_ATTEMPTS));
}

// ─── Bodový odznak ────────────────────────────────────────────────────────────
export function PointsBadge({ points, max }: { points: number; max: number }) {
  return (
    <div className="flex items-center gap-1 bg-white/10 rounded-full px-3 py-1">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <polygon points="7,1 8.8,5.2 13.5,5.5 10,8.5 11.1,13 7,10.5 2.9,13 4,8.5 0.5,5.5 5.2,5.2" fill="currentColor" opacity="0.8"/>
      </svg>
      <span className="text-xs font-bold">{points}/{max} bodů</span>
    </div>
  );
}

// ─── Legenda v béžové kartě ───────────────────────────────────────────────────
export function LegendCard({ text }: { text: string }) {
  return (
    <div className="relative bg-paper text-ink px-4 py-4 pr-11 shadow-xl shadow-ink/40">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/detail/legenda.png"
        alt=""
        aria-hidden="true"
        className="absolute -top-4 -right-3 w-14 h-14 object-contain drop-shadow-md"
      />
      <p className="text-[15px] leading-relaxed whitespace-pre-line">{text}</p>
    </div>
  );
}

// ─── Bublina s textem + postava Gutenberga u okraje ──────────────────────────
export function GutenbergHint({ text, side }: { text: string; side: "left" | "right" }) {
  const isLeft = side === "left";

  return (
    /* -mx-5 ruší vodorovný padding stránky, aby postava mohla dosáhnout
       až na okraj displeje a zanořit se do něj. */
    <div className={`-mx-5 flex flex-col ${isLeft ? "items-start" : "items-end"}`}>
      <div className="relative mx-5 max-w-[85%] bg-ink-soft/90 backdrop-blur-sm text-paper rounded-3xl px-4 py-3 shadow-lg shadow-ink/50">
        <p className="text-[15px] leading-relaxed text-center whitespace-pre-line">{text}</p>
        {/* ocásek bubliny mířící dolů k postavě */}
        <div
          className={`absolute -bottom-2 ${isLeft ? "left-10" : "right-10"} w-5 h-5 bg-ink-soft/90 rotate-45 rounded-sm`}
        />
      </div>

      {/* Postava leží podél okraje – hlavou vzhůru, tělem napůl mimo stránku. */}
      <div className={`w-28 h-28 -mt-1 ${isLeft ? "-ml-14" : "-mr-14"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/Gutenberg.svg"
          alt=""
          aria-hidden="true"
          className={`w-full h-full object-contain animate-drift ${
            isLeft ? "rotate-70" : "-rotate-70"
          }`}
        />
      </div>
    </div>
  );
}

// ─── Úvod stanoviště (legenda + nápověda, dole tlačítko QR kód) ─────────────
export function TeaserScreen({
  question,
  onQRClick,
}: {
  question: PlayerQuestion;
  onQRClick: () => void;
}) {
  const isPhoto = question.answer_mode === "photo";
  // Bublina se střídá vlevo/vpravo podle pořadí, aby nezakrývala pořád
  // stejnou část fotky.
  const hintSide = (question.order_number ?? 0) % 2 === 0 ? "left" : "right";

  return (
    <MobileContainer
      bg={question.background_url ?? undefined}
      bgAlt=""
      scrim="soft"
      bgFit="frame"
      priority
    >
      <div className="px-5 pt-8 flex flex-col gap-6">
        <LegendCard text={question.legend_text} />

        {question.gutenberg_hint && (
          <GutenbergHint text={question.gutenberg_hint} side={hintSide} />
        )}

        {isPhoto && (
          <div className="self-center bg-ink/70 backdrop-blur-sm border border-paper/25 rounded-full px-4 py-1.5 text-paper/90 text-sm">
            Na tomto stanovišti budeš fotit
          </div>
        )}
      </div>

      {/* Volné místo pro fotku pod obsahem */}
      <div className="flex-1 min-h-24" />
      <div className="h-28" />

      <BottomNav onQRClick={onQRClick} />
    </MobileContainer>
  );
}

// ─── Po správné odpovědi / nahrání fotky ─────────────────────────────────────
export function CorrectScreen({
  question,
  points,
  awaitingGrade,
  onContinue,
}: {
  question: PlayerQuestion;
  points: number;
  /** fotka skupiny ze třídy – body doplní knihovník */
  awaitingGrade: boolean;
  onContinue: () => void;
}) {
  const isPhoto = question.answer_mode === "photo";
  return (
    <MobileContainer
      bg={question.background_url ?? undefined}
      scrim="full"
      bgFit="frame"
    >
      <div className="flex-1 flex flex-col items-center justify-center px-6 gap-5 text-center">
        <div className="w-16 h-16 rounded-full bg-paper/15 border-2 border-paper/40 flex items-center justify-center">
          <svg width="34" height="34" viewBox="0 0 40 40" fill="none">
            <path d="M10 20l7 7 13-13" stroke="var(--color-gold)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>

        <div>
          <h2 className="on-photo text-3xl font-extrabold text-gold">
            {isPhoto ? "Hotovo!" : "Správně!"}
          </h2>
          <p className="on-photo text-paper/85 mt-1 text-lg">
            {awaitingGrade ? (
              "Fotku máme. Body doplní knihovník."
            ) : (
              <>
                Získáváš{" "}
                <span className="text-paper font-bold">{points} bodů</span>
              </>
            )}
          </p>
        </div>

        {/* Gutenbergova poznámka – reakce postavy na splněný úkol */}
        {question.gutenberg_note && (
          <GutenbergHint text={question.gutenberg_note} side="right" />
        )}

        <button
          onClick={onContinue}
          className="mt-2 w-full bg-paper text-ink rounded-[var(--radius-btn)] font-black text-xl py-4 shadow-xl shadow-ink/50 active:scale-[0.97] transition-transform"
        >
          DALŠÍ STANOVIŠTĚ →
        </button>
      </div>
      <div className="h-28" />
      <BottomNav showQR={false} />
    </MobileContainer>
  );
}

// ─── Foto úkol (po naskenování QR) ───────────────────────────────────────────
export function PhotoAnswerScreen({
  question,
  photoPreview,
  uploading,
  onSelect,
  onRetake,
  onSubmit,
  footer,
}: {
  question: PlayerQuestion;
  photoPreview: string | null;
  uploading: boolean;
  onSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRetake: () => void;
  onSubmit: () => void;
  /** doplněk pod úkolem (jen v náhledu pro knihovnice) */
  footer?: ReactNode;
}) {
  return (
    <MobileContainer>
      <div className="flex items-center justify-between px-4 pt-4">
        <div className="bg-purple-600/30 text-purple-200 text-xs px-3 py-1 rounded-full">
          📷 Foto odpověď
        </div>
      </div>

      <div className="flex-1 flex flex-col px-6 pt-4 gap-4">
        {question.background_url && (
          <div className="w-full h-40 rounded-2xl overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={question.background_url} alt="" className="w-full h-full object-cover" />
          </div>
        )}

        <div className="bg-purple-600/15 border border-purple-500/30 rounded-2xl p-4">
          <p className="text-white/60 text-xs font-semibold uppercase tracking-wider mb-2">Tvůj úkol</p>
          <p className="text-white font-semibold text-lg leading-snug">{question.question_text}</p>
        </div>

        {photoPreview ? (
          <div className="flex flex-col gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoPreview} alt="Náhled" className="w-full rounded-2xl bg-black max-h-96 object-contain" />
            <div className="flex gap-2">
              <button
                onClick={onRetake}
                className="flex-1 bg-white/10 rounded-2xl py-3 font-bold"
              >
                📷 Vyfotit znovu
              </button>
              <button
                onClick={onSubmit}
                disabled={uploading}
                className="flex-1 bg-white text-[#0B5ED7] rounded-2xl font-black py-3 disabled:opacity-40"
              >
                {uploading ? "Odesílám…" : "ODESLAT"}
              </button>
            </div>
          </div>
        ) : (
          <label className="block">
            <input type="file" accept="image/*" capture="environment" onChange={onSelect} className="hidden" />
            <div className="w-full bg-white text-[#0B5ED7] rounded-3xl font-black text-xl py-5 shadow-xl text-center cursor-pointer">
              📷 VYFOTIT
            </div>
          </label>
        )}

        {footer}
      </div>

      <BottomNav showQR={false} />
      <div className="pb-8" />
    </MobileContainer>
  );
}

// ─── Textová odpověď (po naskenování QR) ─────────────────────────────────────
export function TextAnswerScreen({
  question,
  answer,
  answer2,
  onAnswer,
  onAnswer2,
  attempts,
  wrongMsg,
  submitting,
  onSubmit,
  onContinue,
  footer,
}: {
  question: PlayerQuestion;
  answer: string;
  answer2: string;
  onAnswer: (value: string) => void;
  onAnswer2: (value: string) => void;
  attempts: number;
  wrongMsg: string;
  submitting: boolean;
  onSubmit: () => void;
  onContinue: () => void;
  /** doplněk pod formulářem (jen v náhledu pro knihovnice) */
  footer?: ReactNode;
}) {
  const attemptsLeft = MAX_ATTEMPTS - attempts;
  const isOutOfAttempts = attempts >= MAX_ATTEMPTS;
  const hasSecond = !!question.question_text_2?.trim();
  // U dvou podotázek jde odeslat teprve, když jsou vyplněná obě pole.
  const canSubmit = !!answer.trim() && (!hasSecond || !!answer2.trim());

  return (
    <MobileContainer>
      <div className="flex items-center justify-between px-4 pt-4">
        <PointsBadge points={pointsForAttempt(question.max_points, attempts)} max={question.max_points ?? 0} />
      </div>

      <div className="flex-1 flex flex-col px-6 pt-6 gap-4">
        {question.background_url && (
          <div className="w-full h-48 rounded-2xl overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={question.background_url} alt="Otázka" className="w-full h-full object-cover" />
          </div>
        )}

        <div className="bg-white/15 rounded-2xl p-4 border border-white/20">
          <p className="text-white/60 text-xs font-semibold uppercase tracking-wider mb-2">
            {hasSecond ? "První otázka" : "Otázka"}
          </p>
          <p className="text-white font-semibold text-lg leading-snug">{question.question_text}</p>
        </div>

        <input
          type="text"
          value={answer}
          onChange={(e) => onAnswer(e.target.value)}
          disabled={isOutOfAttempts}
          onKeyDown={(e) => e.key === "Enter" && canSubmit && onSubmit()}
          placeholder="Tvoje odpověď…"
          className="bg-white/10 border-2 border-white/30 rounded-2xl px-4 py-3
                     text-white placeholder:text-white/40 outline-none focus:border-white
                     disabled:opacity-50"
        />

        {hasSecond && (
          <>
            <div className="bg-white/15 rounded-2xl p-4 border border-white/20">
              <p className="text-white/60 text-xs font-semibold uppercase tracking-wider mb-2">
                Druhá otázka
              </p>
              <p className="text-white font-semibold text-lg leading-snug">
                {question.question_text_2}
              </p>
            </div>

            <input
              type="text"
              value={answer2}
              onChange={(e) => onAnswer2(e.target.value)}
              disabled={isOutOfAttempts}
              onKeyDown={(e) => e.key === "Enter" && canSubmit && onSubmit()}
              placeholder="Tvoje druhá odpověď…"
              className="bg-white/10 border-2 border-white/30 rounded-2xl px-4 py-3
                         text-white placeholder:text-white/40 outline-none focus:border-white
                         disabled:opacity-50"
            />
          </>
        )}

        <button
          onClick={onSubmit}
          disabled={!canSubmit || submitting || isOutOfAttempts}
          className="bg-paper text-ink rounded-2xl py-3 font-bold text-lg disabled:opacity-40 active:scale-[0.98] transition-transform"
        >
          {hasSecond ? "ODESLAT OBĚ ODPOVĚDI" : "ODESLAT"}
        </button>

        {wrongMsg && (
          <div className={`rounded-xl px-4 py-3 text-sm font-medium ${
            isOutOfAttempts ? "bg-orange-400/20 text-orange-300" : "bg-red-400/20 text-red-300"
          }`}>
            {wrongMsg}
            {isOutOfAttempts && (
              <button onClick={onContinue} className="block mt-2 text-white/60 underline text-xs">
                Pokračovat bez bodů →
              </button>
            )}
          </div>
        )}

        {!isOutOfAttempts && attempts > 0 && !wrongMsg && (
          <p className="text-white/40 text-xs text-center">
            Zbývá {attemptsLeft} {attemptsLeft === 1 ? "pokus" : "pokusy"}
          </p>
        )}

        {footer}
      </div>

      <BottomNav showQR={false} />
      <div className="pb-8" />
    </MobileContainer>
  );
}
