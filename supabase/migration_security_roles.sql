-- ============================================================
-- Migrace: zabezpečení databáze + role knihovnic
--
-- Co dělá:
--   1) Role knihovnic: "editor" (smí všechno) a "lektor" (třídy,
--      skupiny a hodnocení – ne otázky). Přihlašují se e-mailem
--      a heslem přes Supabase Auth.
--   2) Hráči (anonymní) už nemůžou nic mazat ani přepisovat. Hru
--      ovládají jen přes bezpečné funkce níže (vytvořit skupinu,
--      odeslat odpověď, nahrát fotku…).
--   3) Správné odpovědi už hráčům do prohlížeče nechodí – odpověď
--      kontroluje databáze.
--   4) Body skupiny počítá databáze sama jako součet bodů z odpovědí,
--      takže se nedají "přičíst" zvenku a sedí i po smazání odpovědi.
--   5) Jedna odpověď na otázku na skupinu (žádné opakované bodování).
--   6) Fotky: hráči smí nahrávat jen do složky answers/, max 10 MB,
--      jen obrázky. Seznam fotek vidí jen knihovnice.
--
-- Spusť CELÝ soubor v Supabase → SQL Editor → New query.
-- Běží v jedné transakci: když cokoli selže, nezmění se nic.
--
-- !!! Spusť ho ve stejnou chvíli, kdy nasadíš novou verzi webu
--     (nejlépe mimo dobu, kdy se hraje). Stará verze webu s novou
--     databází nefunguje a naopak.
-- ============================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

-- ------------------------------------------------------------
-- 1) Role knihovnic
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff (
  user_id     UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('editor', 'lektor')),
  name        TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION is_staff() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM staff WHERE user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION is_editor() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM staff WHERE user_id = auth.uid() AND role = 'editor');
$$;

-- Každá knihovnice si smí přečíst svůj vlastní záznam (kvůli roli v adminu).
DROP POLICY IF EXISTS staff_read_own ON staff;
CREATE POLICY staff_read_own ON staff
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ------------------------------------------------------------
-- 2) Nové sloupce a tabulky
-- ------------------------------------------------------------

-- Tajný klíč skupiny – zná ho jen zařízení, které skupinu založilo.
-- Bez něj nejde za skupinu odpovídat ani ji přejmenovat.
ALTER TABLE groups ADD COLUMN IF NOT EXISTS secret UUID NOT NULL DEFAULT gen_random_uuid();

-- Počet špatných pokusů u rozehrané otázky (kvůli bodům za pokusy).
CREATE TABLE IF NOT EXISTS answer_attempts (
  group_id     UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  question_id  INTEGER NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, question_id)
);
ALTER TABLE answer_attempts ENABLE ROW LEVEL SECURITY;

-- Jedna odpověď na otázku na skupinu.
-- Pokud už v databázi duplicity jsou (opakované odeslání), necháme
-- z každé dvojice skupina+otázka tu s nejvíc body (při shodě nejstarší).
DELETE FROM answers a
USING answers b
WHERE a.group_id = b.group_id
  AND a.question_id = b.question_id
  AND a.id <> b.id
  AND (a.points_earned < b.points_earned
       OR (a.points_earned = b.points_earned AND a.completed_at > b.completed_at)
       OR (a.points_earned = b.points_earned AND a.completed_at = b.completed_at AND a.id > b.id));

CREATE UNIQUE INDEX IF NOT EXISTS answers_one_per_question
  ON answers (group_id, question_id);

-- ------------------------------------------------------------
-- 3) Body skupiny = součet bodů z jejích odpovědí
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION zg_recalc_group_points() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    UPDATE groups SET total_points =
      (SELECT COALESCE(SUM(points_earned), 0) FROM answers WHERE group_id = OLD.group_id)
    WHERE id = OLD.group_id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    UPDATE groups SET total_points =
      (SELECT COALESCE(SUM(points_earned), 0) FROM answers WHERE group_id = NEW.group_id)
    WHERE id = NEW.group_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS answers_recalc_points ON answers;
CREATE TRIGGER answers_recalc_points
  AFTER INSERT OR UPDATE OF points_earned, group_id OR DELETE ON answers
  FOR EACH ROW EXECUTE FUNCTION zg_recalc_group_points();

-- Srovnat body všech skupin podle skutečných odpovědí.
UPDATE groups g SET total_points =
  (SELECT COALESCE(SUM(points_earned), 0) FROM answers a WHERE a.group_id = g.id);

-- Stará funkce na přičítání bodů už není potřeba (a byla zneužitelná).
DROP FUNCTION IF EXISTS increment_group_points(UUID, INTEGER);

-- ------------------------------------------------------------
-- 4) Pravidla přístupu (RLS) – nejdřív smazat všechna stará
-- ------------------------------------------------------------
DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN
    SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('questions', 'classes', 'groups', 'answers')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

ALTER TABLE classes   ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups    ENABLE ROW LEVEL SECURITY;
ALTER TABLE answers   ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;

-- OTÁZKY: hráči čtou (bez správných odpovědí – viz sloupce níže),
-- měnit smí jen editor.
CREATE POLICY questions_read_public ON questions
  FOR SELECT TO anon USING (true);
CREATE POLICY questions_read_staff ON questions
  FOR SELECT TO authenticated USING (is_staff());
CREATE POLICY questions_insert_editor ON questions
  FOR INSERT TO authenticated WITH CHECK (is_editor());
CREATE POLICY questions_update_editor ON questions
  FOR UPDATE TO authenticated USING (is_editor()) WITH CHECK (is_editor());
CREATE POLICY questions_delete_editor ON questions
  FOR DELETE TO authenticated USING (is_editor());

-- TŘÍDY: jen knihovnice (editor i lektor). Hráč třídu najde přes
-- funkci find_class(pin), seznam všech PINů neuvidí.
CREATE POLICY classes_all_staff ON classes
  FOR ALL TO authenticated USING (is_staff()) WITH CHECK (is_staff());

-- SKUPINY: hráči čtou žebříček (bez tajného klíče – viz sloupce níže),
-- zakládají je přes funkci create_group. Měnit/mazat smí knihovnice.
CREATE POLICY groups_read_public ON groups
  FOR SELECT TO anon USING (true);
CREATE POLICY groups_all_staff ON groups
  FOR ALL TO authenticated USING (is_staff()) WITH CHECK (is_staff());

-- ODPOVĚDI: hráči jen přes funkce, číst/hodnotit/mazat smí knihovnice.
CREATE POLICY answers_all_staff ON answers
  FOR ALL TO authenticated USING (is_staff()) WITH CHECK (is_staff());

-- Které sloupce smí anonymní hráč vůbec číst
REVOKE ALL ON questions, classes, groups, answers, answer_attempts, staff FROM anon;
GRANT SELECT (id, order_number, background_url, legend_text, question_text,
              question_text_2, gutenberg_hint, gutenberg_note, qr_value,
              max_points, answer_mode, auto_grade, is_fixed_first, is_fixed_last)
  ON questions TO anon;
GRANT SELECT (id, class_id, is_solo, name, total_points, created_at)
  ON groups TO anon;

-- Přihlášený (knihovnice) – RLS výše stejně pustí jen ty, kdo jsou ve staff.
REVOKE ALL ON answer_attempts FROM authenticated;
GRANT SELECT ON answer_attempts TO authenticated;
GRANT SELECT ON staff TO authenticated;

-- ------------------------------------------------------------
-- 5) Kontrola odpovědí (stejná pravidla jako dřív v aplikaci):
--    bez ohledu na velikost písmen, diakritiku, mezery navíc a
--    interpunkci na konci; víc variant oddělených čárkou.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION zg_normalise(v TEXT) RETURNS TEXT
LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  SELECT btrim(regexp_replace(
           regexp_replace(lower(extensions.unaccent(btrim(COALESCE(v, '')))), '[.,;!?]+$', ''),
           '\s+', ' ', 'g'));
$$;

CREATE OR REPLACE FUNCTION zg_is_correct(given TEXT, correct TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  SELECT zg_normalise(given) <> '' AND EXISTS (
    SELECT 1 FROM unnest(string_to_array(COALESCE(correct, ''), ',')) AS variant
    WHERE zg_normalise(variant) <> '' AND zg_normalise(variant) = zg_normalise(given)
  );
$$;

-- Ověří, že skupina existuje a volající zná její tajný klíč.
CREATE OR REPLACE FUNCTION zg_check_group(p_group UUID, p_secret UUID) RETURNS groups
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE g groups;
BEGIN
  SELECT * INTO g FROM groups WHERE id = p_group AND secret = p_secret;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'GROUP_NOT_FOUND';
  END IF;
  RETURN g;
END;
$$;

-- ------------------------------------------------------------
-- 6) Funkce pro hráče
-- ------------------------------------------------------------

-- Najde třídu podle PINu (vrací jen id a název).
CREATE OR REPLACE FUNCTION find_class(p_pin TEXT)
RETURNS TABLE (id UUID, name TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id, c.name FROM classes c WHERE c.pin = p_pin LIMIT 1;
$$;

-- Založí skupinu. p_pin = NULL → sólo hráč.
CREATE OR REPLACE FUNCTION create_group(p_name TEXT, p_pin TEXT, p_order TEXT[])
RETURNS TABLE (id UUID, secret UUID, name TEXT, class_id UUID, class_name TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
  v_name  TEXT := left(btrim(COALESCE(p_name, '')), 30);
  v_class classes;
  v_group groups;
BEGIN
  IF v_name = '' THEN
    RAISE EXCEPTION 'NAME_EMPTY';
  END IF;
  IF p_order IS NULL OR array_length(p_order, 1) IS NULL
     OR array_length(p_order, 1) > 200 THEN
    RAISE EXCEPTION 'ORDER_INVALID';
  END IF;

  IF p_pin IS NOT NULL THEN
    SELECT * INTO v_class FROM classes c WHERE c.pin = p_pin;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'PIN_NOT_FOUND';
    END IF;
  ELSE
    -- sólo jméno musí být unikátní; při kolizi přidáme číslo
    WHILE EXISTS (SELECT 1 FROM groups g WHERE g.is_solo AND g.name = v_name) LOOP
      v_name := left(btrim(COALESCE(p_name, '')), 25) || '_' || floor(random() * 1000)::INT;
    END LOOP;
  END IF;

  INSERT INTO groups (class_id, name, question_order, total_points, is_solo)
  VALUES (v_class.id, v_name, p_order, 0, p_pin IS NULL)
  RETURNING * INTO v_group;

  RETURN QUERY SELECT v_group.id, v_group.secret, v_group.name, v_class.id, v_class.name;
END;
$$;

-- Přejmenování sólo hráče.
CREATE OR REPLACE FUNCTION rename_solo_group(p_group UUID, p_secret UUID, p_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g groups := zg_check_group(p_group, p_secret);
  v_name TEXT := lower(btrim(COALESCE(p_name, '')));
BEGIN
  IF NOT g.is_solo THEN
    RAISE EXCEPTION 'NOT_SOLO';
  END IF;
  IF v_name !~ '^[a-zá-ž0-9_]{1,30}$' THEN
    RAISE EXCEPTION 'NAME_INVALID';
  END IF;
  IF EXISTS (SELECT 1 FROM groups o WHERE o.is_solo AND o.name = v_name AND o.id <> g.id) THEN
    RAISE EXCEPTION 'NAME_TAKEN';
  END IF;
  UPDATE groups SET name = v_name WHERE id = g.id;
  RETURN v_name;
END;
$$;

-- Stav skupiny: kolik otázek má hotových.
CREATE OR REPLACE FUNCTION group_answer_count(p_group UUID, p_secret UUID)
RETURNS INTEGER
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE g groups := zg_check_group(p_group, p_secret);
BEGIN
  RETURN (SELECT count(*) FROM answers WHERE group_id = g.id);
END;
$$;

-- Stav jedné otázky pro skupinu: už je hotová? kolik pokusů padlo?
CREATE OR REPLACE FUNCTION question_state(p_group UUID, p_secret UUID, p_question INTEGER)
RETURNS JSON
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g groups := zg_check_group(p_group, p_secret);
  a answers;
BEGIN
  SELECT * INTO a FROM answers WHERE group_id = g.id AND question_id = p_question;
  RETURN json_build_object(
    'answered', a.id IS NOT NULL,
    'points', a.points_earned,
    'attempts', COALESCE((SELECT attempts FROM answer_attempts
                          WHERE group_id = g.id AND question_id = p_question), 0)
  );
END;
$$;

-- Odeslání textové odpovědi. Vrací JSON:
--   status: 'correct' | 'wrong' | 'failed' (došly pokusy) | 'already'
--   points, attempts_left, first_ok, second_ok, solution (jen u 'failed')
CREATE OR REPLACE FUNCTION submit_answer(
  p_group UUID, p_secret UUID, p_question INTEGER, p_answer TEXT, p_answer_2 TEXT
) RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  max_attempts CONSTANT INTEGER := 3;
  g        groups := zg_check_group(p_group, p_secret);
  q        questions;
  v_prev   INTEGER;
  v_max    INTEGER;
  v_points INTEGER;
  has_2    BOOLEAN;
  ok_1     BOOLEAN;
  ok_2     BOOLEAN;
  v_text   TEXT;
  v_sol    TEXT;
BEGIN
  SELECT * INTO q FROM questions WHERE id = p_question;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'QUESTION_NOT_FOUND';
  END IF;
  IF q.answer_mode = 'photo' THEN
    RAISE EXCEPTION 'PHOTO_QUESTION';
  END IF;

  IF EXISTS (SELECT 1 FROM answers WHERE group_id = g.id AND question_id = q.id) THEN
    RETURN json_build_object('status', 'already');
  END IF;

  -- zamkne řádek s pokusy, ať dvojí rychlé odeslání nezapočítá špatně
  INSERT INTO answer_attempts (group_id, question_id, attempts)
  VALUES (g.id, q.id, 0)
  ON CONFLICT (group_id, question_id) DO NOTHING;
  SELECT attempts INTO v_prev FROM answer_attempts
  WHERE group_id = g.id AND question_id = q.id FOR UPDATE;

  has_2 := COALESCE(btrim(q.question_text_2), '') <> '';
  ok_1  := zg_is_correct(p_answer, q.correct_answer);
  ok_2  := NOT has_2 OR zg_is_correct(p_answer_2, q.correct_answer_2);
  v_text := left(CASE WHEN has_2
                      THEN btrim(COALESCE(p_answer, '')) || ' | ' || btrim(COALESCE(p_answer_2, ''))
                      ELSE btrim(COALESCE(p_answer, '')) END, 500);
  v_max := COALESCE(q.max_points, 0);

  IF ok_1 AND ok_2 THEN
    v_points := GREATEST(1, v_max - v_prev * floor(v_max / max_attempts)::INT);
    INSERT INTO answers (group_id, question_id, answer_text, points_earned, attempts)
    VALUES (g.id, q.id, v_text, v_points, v_prev + 1);
    RETURN json_build_object('status', 'correct', 'points', v_points);
  END IF;

  UPDATE answer_attempts SET attempts = v_prev + 1
  WHERE group_id = g.id AND question_id = q.id;

  IF v_prev + 1 >= max_attempts THEN
    -- došly pokusy → uložit s 0 body a prozradit správnou odpověď
    INSERT INTO answers (group_id, question_id, answer_text, points_earned, attempts)
    VALUES (g.id, q.id, v_text, 0, v_prev + 1);
    v_sol := btrim(split_part(COALESCE(q.correct_answer, ''), ',', 1));
    IF has_2 THEN
      v_sol := v_sol || ' a ' || btrim(split_part(COALESCE(q.correct_answer_2, ''), ',', 1));
    END IF;
    RETURN json_build_object('status', 'failed', 'points', 0, 'solution', v_sol,
                             'first_ok', ok_1, 'second_ok', ok_2);
  END IF;

  RETURN json_build_object(
    'status', 'wrong',
    'attempts_left', max_attempts - (v_prev + 1),
    'first_ok', ok_1,
    'second_ok', ok_2
  );
END;
$$;

-- Odeslání fotky (soubor už je nahraný ve storage, sem jde jen adresa).
-- Sólo hráč dostane rovnou plný počet bodů, skupině ve třídě body
-- přidělí lektor/editor při prezentaci.
CREATE OR REPLACE FUNCTION submit_photo(
  p_group UUID, p_secret UUID, p_question INTEGER, p_photo_url TEXT
) RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g groups := zg_check_group(p_group, p_secret);
  q questions;
  v_points INTEGER;
BEGIN
  SELECT * INTO q FROM questions WHERE id = p_question;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'QUESTION_NOT_FOUND';
  END IF;
  IF q.answer_mode <> 'photo' THEN
    RAISE EXCEPTION 'NOT_PHOTO_QUESTION';
  END IF;
  IF p_photo_url IS NULL OR p_photo_url !~ '/storage/v1/object/public/gutenberg-photos/answers/' THEN
    RAISE EXCEPTION 'PHOTO_URL_INVALID';
  END IF;
  IF EXISTS (SELECT 1 FROM answers WHERE group_id = g.id AND question_id = q.id) THEN
    RETURN json_build_object('status', 'already');
  END IF;

  v_points := CASE WHEN g.is_solo THEN COALESCE(q.max_points, 0) ELSE 0 END;
  INSERT INTO answers (group_id, question_id, answer_text, points_earned, attempts,
                       photo_url, admin_graded, admin_points)
  VALUES (g.id, q.id, '(foto)', v_points, 1, p_photo_url,
          g.is_solo, CASE WHEN g.is_solo THEN v_points END);
  RETURN json_build_object('status', 'correct', 'points', v_points);
END;
$$;

-- Kdo smí funkce volat
REVOKE ALL ON FUNCTION zg_check_group(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION zg_recalc_group_points() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  find_class(TEXT),
  create_group(TEXT, TEXT, TEXT[]),
  rename_solo_group(UUID, UUID, TEXT),
  group_answer_count(UUID, UUID),
  question_state(UUID, UUID, INTEGER),
  submit_answer(UUID, UUID, INTEGER, TEXT, TEXT),
  submit_photo(UUID, UUID, INTEGER, TEXT),
  is_staff(),
  is_editor()
TO anon, authenticated;

-- ------------------------------------------------------------
-- 7) Úložiště fotek
-- ------------------------------------------------------------
UPDATE storage.buckets
SET file_size_limit = 10485760,           -- 10 MB
    allowed_mime_types = ARRAY['image/*']
WHERE id = 'gutenberg-photos';

DROP POLICY IF EXISTS photos_public_read  ON storage.objects;
DROP POLICY IF EXISTS photos_anon_insert  ON storage.objects;
DROP POLICY IF EXISTS photos_anon_delete  ON storage.objects;
DROP POLICY IF EXISTS photos_player_insert ON storage.objects;
DROP POLICY IF EXISTS photos_staff_all     ON storage.objects;

-- Hráč smí jen nahrát novou fotku do složky answers/.
-- (Fotky jdou dál zobrazit přes veřejnou adresu – bucket je veřejný –
--  ale vypsat seznam všech fotek už hráč nemůže.)
CREATE POLICY photos_player_insert ON storage.objects
  FOR INSERT TO anon
  WITH CHECK (bucket_id = 'gutenberg-photos'
              AND (storage.foldername(name))[1] = 'answers');

-- Knihovnice smí všechno (pozadí otázek, mazání fotek…).
CREATE POLICY photos_staff_all ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'gutenberg-photos' AND public.is_staff())
  WITH CHECK (bucket_id = 'gutenberg-photos' AND public.is_staff());

COMMIT;

-- ============================================================
-- PO SPUŠTĚNÍ – založení účtů knihovnic
--
-- Do adminu se přihlašuje JMÉNEM (např. "editor", "ucitel").
-- Supabase ale potřebuje e-mail, takže účet založ jako
-- jméno@zachrangutenberga.cz – aplikace doménu doplní sama.
-- Na tu adresu se nic neposílá.
--
-- 1) Supabase → Authentication → Users → Add user → Create new user
--      e-mail:  editor@zachrangutenberga.cz   + heslo, "Auto Confirm User"
--      e-mail:  ucitel@zachrangutenberga.cz   + heslo, "Auto Confirm User"
-- 2) Supabase → Authentication → Sign In / Providers → Email:
--    VYPNI "Allow new users to sign up", ať si účet nemůže založit
--    kdokoli cizí.
-- 3) Přiřaď role (spusť v SQL Editoru):
--
--    INSERT INTO staff (user_id, role, name)
--    SELECT id, 'editor', 'editor' FROM auth.users WHERE email = 'editor@zachrangutenberga.cz';
--
--    INSERT INTO staff (user_id, role, name)
--    SELECT id, 'lektor', 'ucitel' FROM auth.users WHERE email = 'ucitel@zachrangutenberga.cz';
--
--    Změna role:   UPDATE staff SET role = 'editor' WHERE name = 'ucitel';
--    Odebrání:     DELETE FROM staff WHERE name = 'ucitel';
--    Nové heslo:   Authentication → Users → … → Reset password / Update user
-- ============================================================
