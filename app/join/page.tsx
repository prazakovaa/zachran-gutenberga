"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import MobileContainer from "@/components/layout/MobileContainer";
import Button from "@/components/ui/Button";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { generateQuestionOrder } from "@/lib/questionOrder";

type FoundClass = { id: string; name: string };

function JoinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSession } = useSession();
  const [pin, setPin] = useState("");
  const [groupName, setGroupName] = useState("");
  const [foundClass, setFoundClass] = useState<FoundClass | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingPin, setCheckingPin] = useState(false);
  const [autoFilled, setAutoFilled] = useState(false);
  const autoFillDone = useRef(false);

  const handlePinChange = async (value: string) => {
    const cleaned = value.replace(/\D/g, "").slice(0, 6);
    setPin(cleaned);
    setFoundClass(null);
    setError("");
    if (cleaned.length === 6) {
      setCheckingPin(true);
      const { data, error: dbErr } = await supabase.rpc("find_class", { p_pin: cleaned });
      setCheckingPin(false);
      const cls = data?.[0];
      if (dbErr) setError("Nepodařilo se ověřit PIN. Zkontroluj připojení a zkus to znovu.");
      else if (!cls) setError("PIN třídy nenalezen.");
      else setFoundClass(cls);
    }
  };

  // PIN z QR kódu (/join?pin=123456) vyplníme jen jednou.
  useEffect(() => {
    const urlPin = searchParams.get("pin");
    if (autoFillDone.current || !urlPin || !/^\d{6}$/.test(urlPin)) return;
    autoFillDone.current = true;
    queueMicrotask(() => {
      setAutoFilled(true);
      handlePinChange(urlPin);
    });
  }, [searchParams]);

  const handleJoin = async () => {
    if (!foundClass || !groupName.trim() || loading) return;
    setLoading(true);
    setError("");
    const order = await generateQuestionOrder();
    const { data, error: dbErr } = await supabase.rpc("create_group", {
      p_name: groupName.trim(),
      p_pin: pin,
      p_order: order,
    });
    const group = data?.[0];

    if (dbErr || !group) {
      setError(
        dbErr?.message.includes("PIN_NOT_FOUND")
          ? "PIN třídy už neplatí. Zeptej se vyučujícího."
          : "Nepodařilo se vytvořit skupinu. Zkus to znovu."
      );
      setLoading(false);
      return;
    }

    setSession({
      mode: "group",
      groupId: group.id,
      groupSecret: group.secret,
      groupName: group.name,
      classId: group.class_id,
      className: group.class_name,
      questionOrder: order,
      currentQuestionIndex: 0,
    });
    router.push("/intro");
  };

  const pinValid = foundClass !== null;

  return (
    <MobileContainer bg="/backgrounds/bg1.webp" bgOpacity={10}>
      <section className="flex-1 flex flex-col items-center justify-center px-6 gap-4">
        <h1 className="text-3xl font-extrabold text-center mb-2">Zadej PIN třídy</h1>

        <div className="w-full relative">
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => handlePinChange(e.target.value)}
            className={`w-full text-center text-4xl font-mono tracking-widest
                       bg-white/10 border-2 rounded-2xl py-4 text-white
                       placeholder:text-white/40 outline-none transition-all
                       ${pinValid ? "border-green-400" : error ? "border-red-400" : "border-white"}`}
            placeholder="000000"
          />
          {checkingPin && (
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/50 text-sm animate-pulse">…</span>
          )}
          <p className="text-white/50 text-sm mt-3">PIN ti sdělí tvůj vyučující nebo průvodce.</p>
        </div>

        {error && <p className="text-red-300 text-sm font-medium">{error}</p>}

        {autoFilled && pinValid && (
          <p className="text-green-300 text-sm font-medium">PIN načten z QR kódu</p>
        )}

        <div className={`w-full overflow-hidden transition-all duration-300 ease-in-out ${
          pinValid ? "max-h-40 opacity-100" : "max-h-0 opacity-0"
        }`}>
          <input
            type="text"
            maxLength={30}
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            className="w-full text-center text-2xl font-semibold
                       bg-white/10 border-2 border-white rounded-2xl py-4 text-white
                       placeholder:text-white/40 outline-none mt-1"
            placeholder="Přezdívka skupiny"
            autoFocus={pinValid}
          />
        </div>
      </section>

      <section className="p-6 pb-8 flex flex-col gap-3">
        <Button onClick={handleJoin} disabled={!pinValid || !groupName.trim() || loading}>
          {loading ? "Připojování…" : "ZAČÍT HRÁT"}
        </Button>
        <Button variant="secondary" onClick={() => router.push("/")}>
          Zpět
        </Button>
      </section>
    </MobileContainer>
  );
}

export default function JoinPage() {
  return (
    <Suspense fallback={null}>
      <JoinContent />
    </Suspense>
  );
}
