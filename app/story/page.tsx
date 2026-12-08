"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session";
import MobileContainer from "@/components/layout/MobileContainer";

export default function StoryPage() {
  const router = useRouter();
  const { session, loaded } = useSession();

  useEffect(() => {
    // Počkáme na načtení hry ze sessionStorage – jinak by obnovení stránky
    // hráče vyhodilo na úvod.
    if (!loaded) return;
    if (!session) {
      router.replace("/");
      return;
    }

    const order = session.questionOrder ?? [];
    const idx = session.currentQuestionIndex ?? 0;
    const qrValue = order[idx];

    router.replace(qrValue ? `/story/questions/${encodeURIComponent(qrValue)}` : "/story/end");
  }, [loaded, session, router]);

  return (
    <MobileContainer>
      <div className="flex-1 flex items-center justify-center">
        <div className="text-white/60 text-lg animate-pulse">Načítání…</div>
      </div>
    </MobileContainer>
  );
}
