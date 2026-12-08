-- ============================================================
-- Migrace: upravitelné texty hry (intro a konec)
--
--   game_texts.key   = který text (intro_1 … intro_5, end_title, end_text)
--   game_texts.value = samotný text
--
-- Číst je smí každý (hra je ukazuje hráčům), měnit jen editor.
-- Spusť AŽ PO supabase/migration_security_roles.sql
-- (potřebuje funkci is_editor()).
-- Spusť v Supabase → SQL Editor → New query. Jde spustit i opakovaně –
-- už upravené texty nepřepíše.
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS game_texts (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL DEFAULT '',
  updated_at  TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE game_texts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS game_texts_read ON game_texts;
DROP POLICY IF EXISTS game_texts_write_editor ON game_texts;

CREATE POLICY game_texts_read ON game_texts
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY game_texts_write_editor ON game_texts
  FOR ALL TO authenticated USING (is_editor()) WITH CHECK (is_editor());

REVOKE ALL ON game_texts FROM anon;
GRANT SELECT ON game_texts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON game_texts TO authenticated;

-- Výchozí texty = to, co bylo dosud napsané přímo v aplikaci.
INSERT INTO game_texts (key, value) VALUES
  ('intro_1', 'Vítej... nevíš prosím? Kde? Nebo alespoň kdy, to jsem?'),
  ('intro_2', 'Je tu toho tolik. Knihy, příběhy, informace... Vůbec to nepoznávám.'),
  ('intro_3', 'Jejda! Já se ani nepředstavil. Jmenuji se pan Gutenberg. Před pár dny jsem vynalezl knihtisk. Je to úžasný stroj.'),
  ('intro_4', 'Tady je to také úžasné! Chtěl bych poznat každý kout tohoto místa. Nikdy se mi o tom ani nesnilo.'),
  ('intro_5', 'Myslíš, že by si byl tak laskavý a pomohl bys mi to tu prozkoumat? Moc by to pro mě znamenalo.'),
  ('end_title', 'Gratulujeme!'),
  ('end_text', 'Pomohl jsi Gutenbergovi poznat celou knihovnu. Výborná práce!')
ON CONFLICT (key) DO NOTHING;

COMMIT;
