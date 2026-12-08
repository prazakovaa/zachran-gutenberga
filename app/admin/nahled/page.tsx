"use client";

// ─────────────────────────────────────────────────────────────────────────
// Náhled hry pro knihovnice: všechna stanoviště přesně tak, jak je vidí
// hráč, bez skenování QR kódů a bez ukládání odpovědí. Navíc ukazuje
// správné odpovědi.
//
// Hráčům to hru neulehčí: stránka vyžaduje přihlášení (editor i lektor)
// a správné odpovědi databáze nepřihlášenému nikdy nevydá.
//
// Ovládání: ← → přepíná stanoviště, 1 / 2 / 3 přepíná obrazovku
// (Úvod / Otázka / Hotovo). Tlačítka v náhledu fungují jako ve hře:
// „QR kód“ otevře otázku, „Další stanoviště“ přejde na další.
// ─────────────────────────────────────────────────────────────────────────

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useStaff } from "@/lib/staff";
import AdminGate from "@/components/admin/AdminGate";
import {
  CorrectScreen,
  PhotoAnswerScreen,
  TeaserScreen,
  TextAnswerScreen,
} from "@/components/game/QuestionScreens";
import type { Database } from "@/types/database";

type Question = Database["public"]["Tables"]["questions"]["Row"];
type Phase = "teaser" | "answer" | "done";

const PHASES: { id: Phase; label: string }[] = [
  { id: "teaser", label: "Úvod" },
  { id: "answer", label: "Otázka" },
  { id: "done", label: "Hotovo" },
];

export default function PreviewPage() {
  const staff = useStaff();
  return (
    <AdminGate {...staff}>
      <Suspense fallback={null}>
        <Preview />
      </Suspense>
    </AdminGate>
  );
}

/** Pořadí jako ve hře: pevně první, pak ostatní podle čísla, pevně poslední. */
function gameOrder(list: Question[]): Question[] {
  const first = list.filter((q) => q.is_fixed_first);
  const last = list.filter((q) => q.is_fixed_last && !q.is_fixed_first);
  const middle = list.filter((q) => !q.is_fixed_first && !q.is_fixed_last);
  return [...first, ...middle, ...last];
}

function Preview() {
  const searchParams = useSearchParams();
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>("teaser");

  useEffect(() => {
    supabase
      .from("questions")
      .select("*")
      .order("order_number")
      .then(({ data }) => {
        const ordered = gameOrder(data ?? []);
        setQuestions(ordered);
        const wanted = Number(searchParams.get("q"));
        const start = ordered.findIndex((q) => q.id === wanted);
        if (start > 0) setIdx(start);
      });
    // Úvodní otázku z adresy bereme jen při otevření stránky.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const total = questions?.length ?? 0;

  const goTo = useCallback(
    (i: number, nextPhase: Phase = "teaser") => {
      if (!total) return;
      setIdx(Math.max(0, Math.min(total - 1, i)));
      setPhase(nextPhase);
      window.scrollTo(0, 0);
    },
    [total]
  );

  // Klávesové zkratky pro rychlé procházení
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key === "ArrowRight") goTo(idx + 1);
      else if (e.key === "ArrowLeft") goTo(idx - 1);
      else if (e.key === "1") setPhase("teaser");
      else if (e.key === "2") setPhase("answer");
      else if (e.key === "3") setPhase("done");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, idx]);

  const question = questions?.[idx];

  if (!questions) {
    return (
      <div className="min-h-screen bg-gray-950 text-white/50 flex items-center justify-center animate-pulse">
        Načítám stanoviště…
      </div>
    );
  }

  if (!question) {
    return (
      <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center gap-4">
        <p>Ve hře zatím nejsou žádné otázky.</p>
        <Link href="/admin" className="text-blue-400 underline text-sm">← Zpět do adminu</Link>
      </div>
    );
  }

  return (
    <>
      <Toolbar
        questions={questions}
        idx={idx}
        phase={phase}
        onSelect={(i) => goTo(i)}
        onPhase={setPhase}
      />
      <div className="pt-[52px]">
        <PreviewScreen
          key={`${question.id}-${phase}`}
          question={question}
          phase={phase}
          onOpenQuestion={() => setPhase("answer")}
          onDone={() => setPhase("done")}
          onNext={() => (idx < total - 1 ? goTo(idx + 1) : setPhase("teaser"))}
        />
      </div>
    </>
  );
}

// ─── Lišta náhledu (jen pro knihovnice, ve hře není) ────────────────────────
function Toolbar({
  questions,
  idx,
  phase,
  onSelect,
  onPhase,
}: {
  questions: Question[];
  idx: number;
  phase: Phase;
  onSelect: (i: number) => void;
  onPhase: (p: Phase) => void;
}) {
  const q = questions[idx];
  const btn =
    "h-8 min-w-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 text-sm";

  return (
    <div className="fixed top-0 inset-x-0 z-[60] h-[52px] bg-amber-950/95 backdrop-blur border-b-2 border-amber-400/60 text-white">
      <div className="max-w-3xl mx-auto h-full px-3 flex items-center gap-2 text-sm">
        <Link href="/admin" className="text-amber-200/70 hover:text-white shrink-0" title="Zpět do adminu">
          ✕
        </Link>
        <span className="hidden sm:inline text-amber-300 font-bold text-xs uppercase tracking-wider shrink-0">
          Náhled
        </span>

        <button className={btn} onClick={() => onSelect(idx - 1)} disabled={idx === 0} title="Předchozí (←)">
          ◀
        </button>
        <select
          value={idx}
          onChange={(e) => onSelect(Number(e.target.value))}
          className="min-w-0 flex-1 h-8 bg-white/10 rounded-lg px-2 text-sm outline-none"
          title={`QR: ${q.qr_value}`}
        >
          {questions.map((item, i) => (
            <option key={item.id} value={i} className="bg-gray-900">
              {i + 1}/{questions.length} · #{item.order_number} · {item.qr_value}
              {item.answer_mode === "photo" ? " 📷" : ""}
            </option>
          ))}
        </select>
        <button
          className={btn}
          onClick={() => onSelect(idx + 1)}
          disabled={idx === questions.length - 1}
          title="Další (→)"
        >
          ▶
        </button>

        <div className="flex rounded-lg overflow-hidden border border-white/15 shrink-0">
          {PHASES.map((p, i) => (
            <button
              key={p.id}
              onClick={() => onPhase(p.id)}
              title={`${p.label} (${i + 1})`}
              className={`h-8 px-2 text-xs ${
                phase === p.id ? "bg-amber-400 text-gray-950 font-bold" : "hover:bg-white/10"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Jedna obrazovka stanoviště ─────────────────────────────────────────────
function PreviewScreen({
  question,
  phase,
  onOpenQuestion,
  onDone,
  onNext,
}: {
  question: Question;
  phase: Phase;
  onOpenQuestion: () => void;
  onDone: () => void;
  onNext: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const [answer2, setAnswer2] = useState("");
  const isPhoto = question.answer_mode === "photo";
  const maxPoints = question.max_points ?? 0;

  const solution = useMemo(() => <SolutionBox question={question} />, [question]);

  if (phase === "teaser") {
    return <TeaserScreen question={question} onQRClick={onOpenQuestion} />;
  }

  if (phase === "done") {
    return (
      <CorrectScreen
        question={question}
        points={maxPoints}
        awaitingGrade={false}
        onContinue={onNext}
      />
    );
  }

  if (isPhoto) {
    return (
      <PhotoAnswerScreen
        question={question}
        photoPreview={null}
        uploading={false}
        onSelect={() => {}}
        onRetake={() => {}}
        onSubmit={onDone}
        footer={solution}
      />
    );
  }

  return (
    <TextAnswerScreen
      question={question}
      answer={answer}
      answer2={answer2}
      onAnswer={setAnswer}
      onAnswer2={setAnswer2}
      attempts={0}
      wrongMsg=""
      submitting={false}
      onSubmit={onDone}
      onContinue={onNext}
      footer={solution}
    />
  );
}

/** Rámeček se správnou odpovědí – ve hře se nikdy neukazuje. */
function SolutionBox({ question }: { question: Question }) {
  const isPhoto = question.answer_mode === "photo";
  const hasSecond = !!question.question_text_2?.trim();
  const variants = (value: string | null) =>
    (value ?? "").split(",").map((v) => v.trim()).filter(Boolean);

  const row = (title: string, value: string | null) => {
    const list = variants(value);
    return (
      <div>
        <p className="text-amber-300/80 text-[11px] uppercase tracking-wider">{title}</p>
        {list.length ? (
          <p className="text-white font-semibold">
            {list[0]}
            {list.length > 1 && (
              <span className="text-white/50 font-normal"> · uznává se i: {list.slice(1).join(", ")}</span>
            )}
          </p>
        ) : (
          <p className="text-red-300 font-semibold">⚠ Správná odpověď není vyplněná!</p>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-xl border-2 border-dashed border-amber-400/60 bg-amber-950/60 px-4 py-3 text-sm flex flex-col gap-2">
      <p className="text-amber-300 text-xs font-bold">👁 Jen v náhledu – hráč tohle nevidí</p>
      {isPhoto ? (
        <p className="text-white/80">
          Foto úkol · sólo hráč dostane hned {question.max_points ?? 0} b., skupině ve třídě body
          přidělí knihovník (max {question.max_points ?? 0} b.).
        </p>
      ) : (
        <>
          {row(hasSecond ? "Správná odpověď – 1. otázka" : "Správná odpověď", question.correct_answer)}
          {hasSecond && row("Správná odpověď – 2. otázka", question.correct_answer_2)}
          <p className="text-white/50 text-xs">
            Max {question.max_points ?? 0} b. · QR: {question.qr_value}
          </p>
        </>
      )}
    </div>
  );
}
