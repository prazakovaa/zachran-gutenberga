"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import MobileContainer from "@/components/layout/MobileContainer";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { generateQuestionOrder } from "@/lib/questionOrder";
import { generateName } from "@/lib/names";

export default function Home() {
  const router = useRouter();
  const { setSession } = useSession();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  const handleSolo = async () => {
    if (loading) return;
    setLoading(true);
    setStatus("Připravujeme tvé jméno…");

    // Jméno je unikátní – když už ho někdo má, databáze k němu přidá číslo.
    const name = generateName();

    setStatus("Vytváříme tvou hru…");

    const order = await generateQuestionOrder();
    const { data, error } = await supabase.rpc("create_group", {
      p_name: name,
      p_pin: null,
      p_order: order,
    });
    const group = data?.[0];

    if (error || !group) {
      setStatus("Nepodařilo se spustit hru. Zkus to znovu.");
      setLoading(false);
      return;
    }

    setSession({
      mode: "solo",
      groupId: group.id,
      groupSecret: group.secret,
      groupName: group.name,
      classId: null,
      className: null,
      questionOrder: order,
      currentQuestionIndex: 0,
    });

    router.push("/intro");
  };

  return (
    <MobileContainer bg="/backgrounds/bg1.webp" bgOpacity={20}>
      <section className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="mb-8 animate-rise pb-5">
          <img src="/logo.svg" alt="" width={150} height={30} />
        </div>

        <h1 className="font-scribble text-5xl font-extrabold leading-tight">
          Zachraň
          <br />
          Gutenberga
        </h1>
        <p className="mt-6 text-white/70 text-lg leading-relaxed max-w-xs">
          Zažij dobrodružství mezi knihami.
        </p>

        {loading && (
          <p className="mt-6 text-white/50 text-sm animate-pulse">{status}</p>
        )}
      </section>

      <section className="p-15 pb-25 flex flex-col gap-5">
        <Button onClick={handleSolo} disabled={loading}>
          {loading ? "…" : "HRÁT"}
        </Button>
        <Button onClick={() => router.push("/join")} variant="secondary" disabled={loading}>
          HRÁT JAKO TŘÍDA
        </Button>
      </section>
    </MobileContainer>
  );
}