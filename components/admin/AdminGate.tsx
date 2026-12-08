"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { nameToEmail, signOutStaff, type StaffRole } from "@/lib/staff";

// ─── Login ────────────────────────────────────────────────────────────────────
// Přihlášení účtem knihovnice (Supabase Auth). Co kdo smí, hlídá databáze
// podle role v tabulce staff (editor / lektor). Přihlašuje se jménem účtu.
function AdminLogin() {
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const handleLogin = async () => {
    if (busy || !name.trim() || !pw) return;
    setBusy(true);
    setErr("");
    const { error } = await supabase.auth.signInWithPassword({
      email: nameToEmail(name),
      password: pw,
    });
    setBusy(false);
    if (error) {
      setErr(
        error.message.includes("Invalid login")
          ? "Špatné jméno nebo heslo."
          : "Přihlášení se nepodařilo. Zkus to znovu."
      );
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center">
      <div className="w-full max-w-sm px-6 flex flex-col gap-4">
        <h1 className="text-2xl font-bold text-center mb-4">Admin — Zachraň Gutenberga</h1>
        <input
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          value={name}
          onChange={(e) => { setName(e.target.value); setErr(""); }}
          onKeyDown={(e) => e.key === "Enter" && handleLogin()}
          placeholder="Jméno"
          className={`w-full bg-white/10 border rounded-xl px-4 py-3 outline-none text-white
                      placeholder:text-white/40 ${err ? "border-red-500" : "border-white/20"}`}
        />
        <input
          type="password"
          autoComplete="current-password"
          value={pw}
          onChange={(e) => { setPw(e.target.value); setErr(""); }}
          onKeyDown={(e) => e.key === "Enter" && handleLogin()}
          placeholder="Heslo"
          className={`w-full bg-white/10 border rounded-xl px-4 py-3 outline-none text-white
                      placeholder:text-white/40 ${err ? "border-red-500" : "border-white/20"}`}
        />
        {err && <p className="text-red-400 text-sm">{err}</p>}
        <button
          onClick={handleLogin}
          disabled={busy}
          className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-white/10 rounded-xl py-3 font-bold"
        >
          {busy ? "Přihlašuji…" : "Přihlásit se"}
        </button>
      </div>
    </div>
  );
}

/** Obrazovka, když stránka čeká na přihlášení nebo účet nemá oprávnění. */
export default function AdminGate({
  loading,
  name,
  role,
  children,
}: {
  loading: boolean;
  name: string | null;
  role: StaffRole | null;
  children: React.ReactNode;
}) {
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 text-white/50 flex items-center justify-center animate-pulse">
        Načítám…
      </div>
    );
  }
  if (!name) return <AdminLogin />;
  if (!role) {
    return (
      <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center gap-4 px-6 text-center">
        <p>Účet <strong>{name}</strong> nemá do adminu přístup.</p>
        <p className="text-white/50 text-sm">Požádej editora, aby ti přidělil roli.</p>
        <button onClick={signOutStaff} className="text-blue-400 underline text-sm">
          Odhlásit
        </button>
      </div>
    );
  }
  return <>{children}</>;
}

