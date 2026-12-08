"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type StaffRole = "editor" | "lektor";

/**
 * Knihovnice se přihlašují jménem (např. "editor", "ucitel"). Supabase Auth
 * ale potřebuje e-mail, proto ke jménu potichu přidáme tuhle doménu.
 * Účet v Supabase se tedy zakládá jako např. editor@zachrangutenberga.cz.
 * Žádné e-maily se na tu adresu neposílají.
 */
export const STAFF_EMAIL_DOMAIN = "zachrangutenberga.cz";

export function nameToEmail(name: string): string {
  const n = name.trim().toLowerCase();
  return n.includes("@") ? n : `${n}@${STAFF_EMAIL_DOMAIN}`;
}

function emailToName(email: string | undefined): string {
  if (!email) return "";
  return email.endsWith(`@${STAFF_EMAIL_DOMAIN}`) ? email.split("@")[0] : email;
}

export type StaffState = {
  /** true, dokud nevíme, kdo je přihlášený */
  loading: boolean;
  /** jméno přihlášeného účtu (i když nemá roli); null = nikdo nepřihlášený */
  name: string | null;
  /** role knihovnice; null = nepřihlášená nebo účet bez oprávnění */
  role: StaffRole | null;
};

/**
 * Přihlášená knihovnice a její role (editor / lektor).
 * Role se čte z tabulky `staff` – co kdo smí, ale hlídá hlavně databáze.
 */
export function useStaff(): StaffState {
  const [state, setState] = useState<StaffState>({ loading: true, name: null, role: null });

  useEffect(() => {
    let active = true;

    const resolve = async (user: User | null) => {
      if (!user) {
        if (active) setState({ loading: false, name: null, role: null });
        return;
      }
      const { data } = await supabase
        .from("staff")
        .select("role, name")
        .eq("user_id", user.id)
        .maybeSingle();
      if (active) {
        setState({
          loading: false,
          name: data?.name || emailToName(user.email) || "účet",
          role: data?.role ?? null,
        });
      }
    };

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Supabase doporučuje nevolat další dotazy přímo uvnitř callbacku.
      setTimeout(() => resolve(session?.user ?? null), 0);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}

export async function signOutStaff() {
  await supabase.auth.signOut();
}
