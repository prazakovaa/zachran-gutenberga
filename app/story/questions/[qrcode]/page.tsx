"use client";

import { use, useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import MobileContainer from "@/components/layout/MobileContainer";
import BottomNav from "@/components/layout/BottomNav";
import { supabase } from "@/lib/supabase";
import { downscaleImage } from "@/lib/image";
import { useSession } from "@/lib/session";
import {
  CorrectScreen,
  MAX_ATTEMPTS,
  PhotoAnswerScreen,
  TeaserScreen,
  TextAnswerScreen,
  type PlayerQuestion,
} from "@/components/game/QuestionScreens";

// Správné odpovědi hráč do prohlížeče nedostane – kontroluje je databáze.
type Question = PlayerQuestion;
const QUESTION_COLUMNS =
  "id, order_number, background_url, legend_text, question_text, question_text_2, " +
  "gutenberg_hint, gutenberg_note, qr_value, max_points, answer_mode, auto_grade, " +
  "is_fixed_first, is_fixed_last";

type SubmitResult = {
  status: "correct" | "wrong" | "failed" | "already";
  points?: number;
  attempts_left?: number;
  first_ok?: boolean;
  second_ok?: boolean;
  solution?: string;
};

type QuestionState = { answered: boolean; points: number | null; attempts: number };

const PHOTO_MAX_WIDTH = 1600;

/** QR hodnota smí obsahovat mezery a diakritiku („vstupní hala“). V adrese
    stránky i v naskenované URL je ale zakódovaná („vstupn%C3%AD%20hala“),
    proto ji před porovnáním převedeme zpátky na běžný text. */
function decodeQRValue(value: string): string {
  let out = value;
  try {
    out = decodeURIComponent(value);
  } catch {
    // neplatné kódování – necháme, jak je
  }
  return out.normalize("NFC").trim();
}
const SCAN_MAX_WIDTH = 640;     // QR kód stačí hledat ve zmenšeném snímku
const SCAN_INTERVAL_MS = 150;   // ~7 pokusů za sekundu šetří baterii

// ─── QR scanner overlay ───────────────────────────────────────────────────────
function QRScanner({
  onResult,
  onClose,
}: {
  onResult: (value: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let found = false;
    let lastScan = 0;
    let jsQR: typeof import("jsqr").default | null = null;

    const tick = (now: number) => {
      if (!active || found) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (
        jsQR && video && canvas &&
        video.readyState === video.HAVE_ENOUGH_DATA &&
        now - lastScan >= SCAN_INTERVAL_MS
      ) {
        lastScan = now;
        const scale = Math.min(1, SCAN_MAX_WIDTH / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code) {
            found = true;
            onResult(code.data);
            return;
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    const startCamera = async () => {
      try {
        const [stream, lib] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }),
          import("jsqr"),
        ]);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        jsQR = lib.default;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        if (active) setError("Kamera není dostupná. Povol prosím přístup ke kameře v prohlížeči.");
      }
    };

    startCamera();

    return () => {
      active = false;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult]);

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center">
      <div className="relative w-full max-w-md aspect-square">
        <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
        <canvas ref={canvasRef} className="hidden" />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-2/3 h-2/3 border-2 border-white/80 rounded-xl relative">
            <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-white rounded-tl-lg" />
            <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-white rounded-tr-lg" />
            <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-white rounded-bl-lg" />
            <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-white rounded-br-lg" />
            <div className="absolute inset-x-0 top-1/2 h-0.5 bg-white/40 animate-pulse" />
          </div>
        </div>
      </div>

      {error && <p className="text-red-400 mt-4 text-sm">{error}</p>}

      <p className="text-white/60 mt-6 text-sm px-8 text-center">
        Namiř kameru na QR kód u stanoviště
      </p>

      <button
        onClick={onClose}
        className="mt-6 px-8 py-3 rounded-2xl border border-white/30 text-white/70 text-sm"
      >
        Zrušit
      </button>
    </div>
  );
}

// ─── Hlavní stránka otázky ────────────────────────────────────────────────────
export default function QuestionPage({
  params,
}: {
  params: Promise<{ qrcode: string }>;
}) {
  const { qrcode: rawQrcode } = use(params);
  const qrcode = decodeQRValue(rawQrcode);
  const router = useRouter();
  const { session, loaded, advanceQuestion, clearSession } = useSession();

  const [question, setQuestion] = useState<Question | null>(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<
    "teaser" | "scanning" | "answering" | "correct" | "wrongQR" | "already"
  >("teaser");
  const [answer, setAnswer] = useState("");
  const [answer2, setAnswer2] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [wrongMsg, setWrongMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [earnedPoints, setEarnedPoints] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);


  const [loadError, setLoadError] = useState<string | null>(null);

  const groupId = session?.groupId;
  const groupSecret = session?.groupSecret;

  // Načti otázku z DB podle qr_value z URL + zjisti, jestli ji skupina už nemá hotovou
  useEffect(() => {
    if (!groupId || !groupSecret) return;
    let active = true;
    (async () => {
      const { data, error } = await supabase
        .from("questions")
        .select(QUESTION_COLUMNS)
        .eq("qr_value", qrcode)
        .maybeSingle<Question>();
      if (!active) return;
      if (error) {
        console.error("Chyba při načítání otázky:", error);
        setLoadError(error.message);
        setLoading(false);
        return;
      }
      setLoadError(null);
      setQuestion(data ?? null);

      if (data) {
        const { data: state } = await supabase.rpc("question_state", {
          p_group: groupId,
          p_secret: groupSecret,
          p_question: data.id,
        });
        if (!active) return;
        const st = state as QuestionState | null;
        if (st?.answered) {
          setEarnedPoints(st.points ?? 0);
          setPhase("already");
        } else if (st) {
          setAttempts(st.attempts);
        }
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [qrcode, groupId, groupSecret, reloadKey]);

  // Z "https://www.zachrangutenberga.cz/q5" vytáhne "q5"
  // (a z ".../vstupn%C3%AD%20hala" vytáhne "vstupní hala")
  const extractQRValue = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed.includes("/")) return decodeQRValue(trimmed);
    try {
      const u = new URL(trimmed);
      const parts = u.pathname.split("/").filter(Boolean);
      return decodeQRValue(parts[parts.length - 1] ?? trimmed);
    } catch {
      const parts = trimmed.split("/").filter(Boolean);
      return decodeQRValue(parts[parts.length - 1] ?? trimmed);
    }
  };

  const handleQRResult = useCallback(
    (value: string) => {
      if (!question) return;
      const scanned = extractQRValue(value);
      if (scanned === decodeQRValue(question.qr_value)) {
        setPhase("answering");
      } else {
        setPhase("wrongQR");
      }
    },
    [question]
  );

  const handleSubmitAnswer = async () => {
    if (!question || submitting || !groupId || !groupSecret) return;

    const hasSecond = !!question.question_text_2?.trim();
    setSubmitting(true);
    const { data, error } = await supabase.rpc("submit_answer", {
      p_group: groupId,
      p_secret: groupSecret,
      p_question: question.id,
      p_answer: answer,
      p_answer_2: hasSecond ? answer2 : null,
    });
    setSubmitting(false);

    if (error || !data) {
      setWrongMsg("Odpověď se nepodařilo odeslat. Zkontroluj připojení a zkus to znovu.");
      return;
    }

    const res = data as SubmitResult;

    if (res.status === "correct" || res.status === "already") {
      setEarnedPoints(res.points ?? 0);
      setWrongMsg("");
      setPhase(res.status === "already" ? "already" : "correct");
      return;
    }

    if (res.status === "failed") {
      setAttempts(MAX_ATTEMPTS);
      setWrongMsg(`Špatně. Správná odpověď je: ${res.solution ?? ""}`);
      return;
    }

    // status === "wrong"
    const left = res.attempts_left ?? 0;
    setAttempts(MAX_ATTEMPTS - left);
    // U dvou podotázek napovíme, která z nich je špatně – jinak hráč
    // tápe, přestože jednu má dobře.
    const which =
      hasSecond && res.first_ok !== res.second_ok
        ? res.first_ok
          ? " Druhá odpověď nesedí."
          : " První odpověď nesedí."
        : "";
    setWrongMsg(`Špatně!${which} Máš ještě ${left} ${left === 1 ? "pokus" : "pokusy"}.`);
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handlePhotoSubmit = async () => {
    if (!photoFile || !question || !groupId || !groupSecret || uploadingPhoto) return;
    setUploadingPhoto(true);
    try {
      // Zmenšíme v telefonu – rychlejší odeslání a šetří místo v úložišti.
      // Když to prohlížeč neumí, pošleme originál.
      let body: Blob = photoFile;
      let ext = (photoFile.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      try {
        body = await downscaleImage(photoFile, PHOTO_MAX_WIDTH);
        ext = "webp";
      } catch {
        // necháme originál
      }

      const fileName = `answers/${groupId}/${question.id}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("gutenberg-photos")
        .upload(fileName, body, { contentType: body.type || photoFile.type });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage
        .from("gutenberg-photos")
        .getPublicUrl(fileName);

      // Sólo hráč dostane body rovnou, skupině ve třídě je přidělí knihovník.
      const { data, error: dbErr } = await supabase.rpc("submit_photo", {
        p_group: groupId,
        p_secret: groupSecret,
        p_question: question.id,
        p_photo_url: pub.publicUrl,
      });
      if (dbErr) throw dbErr;

      const res = data as SubmitResult | null;
      setEarnedPoints(res?.points ?? 0);
      setPhase(res?.status === "already" ? "already" : "correct");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(
        msg.toLowerCase().includes("exceeded") || msg.toLowerCase().includes("size")
          ? "Fotka je moc velká. Zkus ji vyfotit znovu."
          : "Nepodařilo se nahrát fotku. Zkontroluj připojení a zkus to znovu."
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleContinue = () => {
    if (!session) { router.push("/"); return; }
    const order = session.questionOrder ?? [];
    const nextIdx = (session.currentQuestionIndex ?? 0) + 1;
    if (nextIdx >= order.length) {
      router.push("/story/end");
      return;
    }
    advanceQuestion();
    const nextQR = order[nextIdx];
    router.push(`/story/questions/${encodeURIComponent(nextQR)}`);
  };

  // Počkáme na session (hydratace ze sessionStorage)
  if (!loaded || !session) return null;

  // Hra založená ještě před aktualizací webu nemá tajný klíč skupiny.
  if (!groupId || !groupSecret) {
    return (
      <MobileContainer>
        <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6 text-center">
          <div className="text-5xl">🔄</div>
          <h2 className="text-2xl font-bold">Hru jsme mezitím vylepšili</h2>
          <p className="text-white/60">Začni prosím novou hru.</p>
          <button
            onClick={() => { clearSession(); router.push("/"); }}
            className="bg-paper text-ink rounded-2xl px-6 py-3 font-bold"
          >
            Nová hra
          </button>
        </div>
      </MobileContainer>
    );
  }

  if (loading) {
    return (
      <MobileContainer>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-white/60 animate-pulse">Načítání otázky…</div>
        </div>
      </MobileContainer>
    );
  }

  // Špatný QR overlay
  if (phase === "wrongQR") {
    return (
      <MobileContainer>
        <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6 text-center">
          <div className="text-6xl">🚫</div>
          <h2 className="text-2xl font-bold">Toto není QR kód pro toto stanoviště</h2>
          <p className="text-white/60">Jdi hledat jinam – správný QR kód tě pustí dál.</p>
          <button
            onClick={() => setPhase("teaser")}
            className="bg-white text-[#0B5ED7] rounded-2xl px-6 py-3 font-bold"
          >
            Zkusit znovu
          </button>
        </div>
        <BottomNav showQR={false} />
      </MobileContainer>
    );
  }

  // Otázku se nepodařilo načíst (výpadek spojení / databáze)
  if (loadError) {
    return (
      <MobileContainer>
        <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6 text-center">
          <div className="text-5xl">📡</div>
          <h2 className="text-2xl font-bold">Otázka se nenačetla</h2>
          <p className="text-white/60">Zkontroluj připojení k internetu a zkus to znovu.</p>
          <button
            onClick={() => { setLoading(true); setReloadKey((k) => k + 1); }}
            className="bg-paper text-ink rounded-2xl px-6 py-3 font-bold"
          >
            Zkusit znovu
          </button>
        </div>
      </MobileContainer>
    );
  }

  // Otázka v databázi už není (smazaná nebo změněná QR hodnota)
  if (!question) {
    return (
      <MobileContainer>
        <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6 text-center">
          <div className="text-5xl">🙈</div>
          <h2 className="text-2xl font-bold">Jejda, tahle otázka nám utekla</h2>
          <p className="text-white/60">Nevadí – můžeš pokračovat na další stanoviště.</p>
          <button
            onClick={handleContinue}
            className="bg-paper text-ink rounded-2xl px-6 py-3 font-bold"
          >
            Přeskočit otázku →
          </button>
        </div>
      </MobileContainer>
    );
  }

  // Stanoviště už má skupina hotové (např. po obnovení stránky)
  if (phase === "already") {
    return (
      <MobileContainer>
        <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6 text-center">
          <div className="text-5xl">✅</div>
          <h2 className="text-2xl font-bold">Tohle stanoviště už máte za sebou</h2>
          <p className="text-white/60">
            Získané body: <span className="text-paper font-bold">{earnedPoints}</span>
          </p>
          <button
            onClick={handleContinue}
            className="bg-paper text-ink rounded-2xl px-6 py-3 font-bold"
          >
            DALŠÍ STANOVIŠTĚ →
          </button>
        </div>
        <BottomNav showQR={false} />
      </MobileContainer>
    );
  }

  if (phase === "scanning") {
    return <QRScanner onResult={handleQRResult} onClose={() => setPhase("teaser")} />;
  }

  const isPhoto = question.answer_mode === "photo";

  if (phase === "correct") {
    return (
      <CorrectScreen
        question={question}
        points={earnedPoints}
        awaitingGrade={isPhoto && earnedPoints === 0 && session.mode === "group"}
        onContinue={handleContinue}
      />
    );
  }

  if (phase === "answering") {
    if (isPhoto) {
      return (
        <PhotoAnswerScreen
          question={question}
          photoPreview={photoPreview}
          uploading={uploadingPhoto}
          onSelect={handlePhotoSelect}
          onRetake={() => { setPhotoFile(null); setPhotoPreview(null); }}
          onSubmit={handlePhotoSubmit}
        />
      );
    }
    return (
      <TextAnswerScreen
        question={question}
        answer={answer}
        answer2={answer2}
        onAnswer={(v) => { setAnswer(v); setWrongMsg(""); }}
        onAnswer2={(v) => { setAnswer2(v); setWrongMsg(""); }}
        attempts={attempts}
        wrongMsg={wrongMsg}
        submitting={submitting}
        onSubmit={handleSubmitAnswer}
        onContinue={handleContinue}
      />
    );
  }

  return <TeaserScreen question={question} onQRClick={() => setPhase("scanning")} />;
}
