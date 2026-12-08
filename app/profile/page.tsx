"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import MobileContainer from "@/components/layout/MobileContainer";
import BottomNav from "@/components/layout/BottomNav";
import Button from "@/components/ui/Button";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { generateName } from "@/lib/names";

export default function ProfilePage() {
  const router = useRouter();
  const { session, loaded, setSession, clearSession } = useSession();
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [editing, setEditing] = useState(false);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");

  const className = session?.className ?? "";
  const groupId = session?.groupId;
  const groupSecret = session?.groupSecret;

  // Bez rozehrané hry sem nepatříme. Čekáme na načtení – jinak by obnovení
  // stránky hráče vždycky vyhodilo na úvod.
  useEffect(() => {
    if (loaded && !session) router.replace("/");
  }, [loaded, session, router]);

  useEffect(() => {
    if (!groupId || !groupSecret) return;
    (async () => {
      const { count: qCount } = await supabase
        .from("questions")
        .select("id", { count: "exact", head: true });
      setTotalQuestions(qCount ?? 0);

      const { data: aCount } = await supabase.rpc("group_answer_count", {
        p_group: groupId,
        p_secret: groupSecret,
      });
      setAnsweredCount(aCount ?? 0);
    })();
  }, [groupId, groupSecret]);

  const handleRename = async () => {
    if (!session?.groupId || !session.groupSecret) return;
    const trimmed = newName.trim().toLowerCase();
    if (!/^[a-zá-ž0-9_]+$/.test(trimmed)) {
      setError("Jen písmena, čísla a podtržítko.");
      return;
    }
    if (trimmed === session.groupName) { setEditing(false); return; }

    // Unikátnost a povolené znaky hlídá i databáze.
    const { data: savedName, error: upErr } = await supabase.rpc("rename_solo_group", {
      p_group: session.groupId,
      p_secret: session.groupSecret,
      p_name: trimmed,
    });
    if (upErr) {
      setError(
        upErr.message.includes("NAME_TAKEN")
          ? "Toto jméno už někdo používá."
          : upErr.message.includes("NAME_INVALID")
          ? "Jen písmena, čísla a podtržítko (max. 30 znaků)."
          : "Jméno se nepodařilo uložit. Zkus to znovu."
      );
      return;
    }

    setSession({ ...session, groupName: savedName ?? trimmed });
    setEditing(false);
    setError("");
  };

  const handleLeaveGame = () => {
    if (!confirm("Opravdu chceš opustit hru? Tvoje odpovědi zůstanou v žebříčku.")) return;
    clearSession();
    router.push("/");
  };

  if (!session) return null;
  const remaining = Math.max(0, totalQuestions - answeredCount);

  return (
    <MobileContainer>
      <div className="flex items-center justify-between px-4 pt-4">
        <button onClick={() => router.back()} className="text-white/60 text-sm">← Zpět</button>
        <h2 className="font-bold text-lg">Profil</h2>
        <div className="w-12" />
      </div>

      <div className="flex-1 px-6 pt-6 flex flex-col gap-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-18 h-18 rounded-full bg-white/10 border-4 border-white/20 flex items-center justify-center text-4xl">
            {session.mode === "solo" ? "🎲" : "👥"}
          </div>

          {editing ? (
            <div className="w-full flex gap-2">
              <input
                value={newName}
                onChange={(e) => { setNewName(e.target.value); setError(""); }}
                className="flex-1 bg-white/10 border-2 border-white/30 rounded-xl px-3 py-2 text-white text-center font-mono"
                maxLength={30}
              />
              <button onClick={handleRename} className="bg-blue-600 hover:bg-blue-500 rounded-xl px-3 py-2 text-sm font-bold">Uložit</button>
              <button
                onClick={() => { setEditing(false); setNewName(session.groupName ?? ""); setError(""); }}
                className="bg-white/10 rounded-xl px-3 py-2 text-sm"
              >
                ✕
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <h3 className="text-2xl font-extrabold">{session.groupName}</h3>
              {session.mode === "solo" && (
                <button
                  onClick={() => { setNewName(session.groupName ?? ""); setEditing(true); }}
                  className="bg-white/10 hover:bg-white/20 rounded-lg w-7 h-7 text-sm"
                  title="Změnit jméno"
                >
                  ✏️
                </button>
              )}
              {session.mode === "solo" && (
                <button
                  onClick={() => { setNewName(generateName()); setEditing(true); }}
                  className="bg-white/10 hover:bg-white/20 rounded-lg w-7 h-7 text-sm"
                  title="Vygenerovat nové"
                >
                  🎲
                </button>
              )}
            </div>
          )}

          {session.mode === "group" && className && (
            <p className="text-white/60 text-sm">Třída <span className="font-bold text-white">{className}</span></p>
          )}
          {session.mode === "solo" && (
            <p className="text-white/60 text-sm">Sólo hráč</p>
          )}
          {error && <p className="text-red-300 text-sm">{error}</p>}
        </div>

        {/* statistiky */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-center">
            <p className="text-3xl font-extrabold text-yellow-300">{answeredCount}</p>
            <p className="text-white/50 text-xs uppercase tracking-wider mt-1">Zodpovězeno</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-center">
            <p className="text-3xl font-extrabold text-blue-300">{remaining}</p>
            <p className="text-white/50 text-xs uppercase tracking-wider mt-1">Zbývá</p>
          </div>
        </div>

        <Button variant="secondary" onClick={handleLeaveGame}>
          Opustit hru
        </Button>
      </div>

      <BottomNav showQR={false} showGame />
      <div className="pb-8" />
    </MobileContainer>
  );
}
