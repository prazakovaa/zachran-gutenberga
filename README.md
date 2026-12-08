# Zachraň Gutenberga

Webová puzzle hra pro krajskou knihovnu. Hráči (sólo nebo skupiny ze třídy) procházejí knihovnou, skenují QR kódy na stanovištích a odpovídají na otázky, které zadávají knihovnice v adminu.

- **Next.js 16** (App Router) + **React 19** + **Tailwind 4**
- **Supabase**: databáze, úložiště fotek, přihlášení knihovnic
- Nasazení: **Vercel**

## Spuštění u sebe

1. `npm install`
2. Vytvoř `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...        # Supabase → Settings → API
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...   # veřejný "anon" klíč
   ```
3. `npm run dev` → http://localhost:3000

Klíč `anon` je veřejný (vidí ho každý prohlížeč). Co s ním jde dělat, určují pravidla v databázi, viz níže. **Klíč `service_role` do aplikace nikdy nedávej.**

## Databáze

| Soubor | K čemu |
| --- | --- |
| `supabase/schema.sql` | tabulky pro **novou** databázi (+ ukázkové otázky) |
| `supabase/migration_security_roles.sql` | pravidla přístupu, role knihovnic, funkce pro hráče |
| `supabase/migration_*.sql` (ostatní) | starší úpravy existující databáze |

Nová databáze: vytvoř veřejný bucket `gutenberg-photos`, spusť `schema.sql` a potom `migration_security_roles.sql`.

### Jak je to zabezpečené

- Hráči nejsou přihlášení. Smí číst otázky (**bez správných odpovědí**) a žebříček. Všechno ostatní dělají přes databázové funkce: `create_group`, `submit_answer`, `submit_photo` atd.
- Každá skupina má tajný klíč (`groups.secret`), který zná jen zařízení, které ji založilo. Bez klíče nejde za skupinu odpovídat.
- Odpovědi kontroluje databáze. Body skupiny jsou vždy součet bodů z jejích odpovědí, přepočítává je databáze sama.
- Na každou otázku má skupina jednu odpověď a tři pokusy.

### Role knihovnic

| Role | Smí |
| --- | --- |
| **editor** | všechno: otázky, pozadí, třídy, skupiny, hodnocení |
| **lektor** | třídy, skupiny, hodnocení fotek, prezentace; **ne** otázky |

Do adminu (`/admin`) se přihlašuje **jménem** a heslem. Účty jsou společné: `editor` (role editor) a `ucitel` (role lektor).

Supabase potřebuje e-mail, proto má účet v Supabase adresu `jméno@zachrangutenberga.cz`. Aplikace doménu doplní sama a nic se na ni neposílá (viz `STAFF_EMAIL_DOMAIN` v `lib/staff.ts`).

Nový účet:
1. Supabase → Authentication → Users → **Add user**: e-mail `jméno@zachrangutenberga.cz`, heslo, zaškrtnout „Auto Confirm User“.
2. V SQL Editoru:
   ```sql
   INSERT INTO staff (user_id, role, name)
   SELECT id, 'lektor', 'ucitel' FROM auth.users WHERE email = 'ucitel@zachrangutenberga.cz';
   ```
3. V Authentication → Sign In / Providers → Email musí být **vypnuté** „Allow new users to sign up“.


## Free tier Supabase

- Projekt se po **7 dnech bez provozu uspí**. Před akcí v knihovně otevři web a zkontroluj, že se načítají otázky. Uspaný projekt se probouzí v Supabase dashboardu.
- Úložiště má 1 GB. Fotky se před odesláním zmenšují. Staré fotky jde smazat v Supabase → Storage.
