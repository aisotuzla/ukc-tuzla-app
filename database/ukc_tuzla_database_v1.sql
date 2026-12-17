-- UKC Tuzla – Sistem za evidenciju kontrolnih pregleda
-- PostgreSQL / Neon DB
-- DEMO PODACI SU POTPUNO IZMIŠLJENI. Ne unositi stvarne podatke prije
-- sigurnosne, pravne i operativne provjere.
-- Pokrenuti kao jednu migraciju u praznoj bazi.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE SCHEMA IF NOT EXISTS ukc;
SET search_path = ukc, public;

-- 1. Organizacija i korisničke uloge
CREATE TABLE clinics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  unit_type text NOT NULL CHECK (unit_type IN ('klinika','poliklinika','zavod','centar')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (clinic_id, name)
);

CREATE TABLE specialties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE app_roles (
  id smallserial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  label text NOT NULL
);

CREATE TABLE staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_subject text UNIQUE, -- ID korisnika iz budućeg sistema prijave; bez lozinki u ovoj tabeli
  first_name text NOT NULL,
  last_name text NOT NULL,
  role_id smallint NOT NULL REFERENCES app_roles(id),
  clinic_id uuid REFERENCES clinics(id),
  department_id uuid REFERENCES departments(id),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL UNIQUE REFERENCES staff(id),
  specialty_id uuid NOT NULL REFERENCES specialties(id),
  room text,
  appointment_minutes smallint NOT NULL DEFAULT 20
    CHECK (appointment_minutes IN (15,20,30)),
  active boolean NOT NULL DEFAULT true
);

-- 2. Centralni profil pacijenta i nezavisni kontrolni zahtjevi
CREATE TABLE patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_no text NOT NULL UNIQUE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone text NOT NULL,
  jmbg_encrypted text, -- opciono; čuvati samo ako postoji opravdan i odobren osnov
  health_card_no_encrypted text, -- opciono
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE referral_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id),
  clinic_id uuid NOT NULL REFERENCES clinics(id),
  department_id uuid REFERENCES departments(id),
  specialty_id uuid REFERENCES specialties(id),
  preferred_doctor_id uuid REFERENCES doctors(id),
  referral_required boolean NOT NULL DEFAULT false,
  referral_issued boolean,
  status text NOT NULL DEFAULT 'na_cekanju' CHECK (status IN (
    'na_cekanju',
    'pozvan_nije_se_javio',
    'vise_puta_pozvan_nije_se_javio',
    'termin_zakazan',
    'potrebno_ponovno_zakazivanje',
    'pregled_obavljen',
    'arhiviran'
  )),
  priority text NOT NULL DEFAULT 'normalan' CHECK (priority IN ('normalan','prioritetan')),
  request_note text,
  created_by uuid REFERENCES staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CHECK (referral_required OR referral_issued IS NULL OR referral_issued = false)
);

-- 3. Pozivi i historija statusa
CREATE TABLE call_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_request_id uuid NOT NULL REFERENCES referral_requests(id),
  called_by uuid NOT NULL REFERENCES staff(id),
  outcome text NOT NULL CHECK (outcome IN (
    'javio_se_zakazati',
    'nije_se_javio',
    'broj_nije_dostupan',
    'odgodio',
    'odbio',
    'trazi_ponovni_poziv',
    'drugo'
  )),
  note text,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE request_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_request_id uuid NOT NULL REFERENCES referral_requests(id),
  old_status text,
  new_status text NOT NULL,
  changed_by uuid REFERENCES staff(id),
  changed_at timestamptz NOT NULL DEFAULT now(),
  reason text
);

-- 4. Rasporedi, blokade i termini
CREATE TABLE doctor_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES doctors(id),
  weekday smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7), -- ISO: pon=1
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  valid_from date NOT NULL DEFAULT CURRENT_DATE,
  valid_until date,
  active boolean NOT NULL DEFAULT true,
  CHECK (ends_at > starts_at)
);

CREATE TABLE schedule_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES doctors(id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text NOT NULL,
  created_by uuid REFERENCES staff(id),
  CHECK (ends_at > starts_at)
);

CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_request_id uuid NOT NULL REFERENCES referral_requests(id),
  doctor_id uuid NOT NULL REFERENCES doctors(id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'zakazan' CHECK (status IN (
    'zakazan','pacijent_stigao','pregled_u_toku','obavljen','nije_dosao','otkazan'
  )),
  room text,
  booked_by uuid REFERENCES staff(id),
  arrived_at timestamptz,
  completed_at timestamptz,
  completion_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  -- Sprečava preklapanje termina istog doktora, uključujući paralelne zahtjeve.
  EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status <> 'otkazan')
);

-- 5. Transferi, audit i sistemske postavke
CREATE TABLE request_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_request_id uuid NOT NULL REFERENCES referral_requests(id),
  from_department_id uuid REFERENCES departments(id),
  to_department_id uuid NOT NULL REFERENCES departments(id),
  transferred_by uuid NOT NULL REFERENCES staff(id),
  reason text NOT NULL,
  transferred_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  actor_staff_id uuid REFERENCES staff(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Indeksi za svakodnevni rad
CREATE INDEX idx_patients_name ON patients (lower(last_name), lower(first_name));
CREATE INDEX idx_patients_phone ON patients (phone);
CREATE INDEX idx_requests_status ON referral_requests (status, created_at);
CREATE INDEX idx_requests_department ON referral_requests (department_id, status);
CREATE INDEX idx_requests_patient ON referral_requests (patient_id);
CREATE INDEX idx_calls_request_date ON call_logs (referral_request_id, attempted_at DESC);
CREATE INDEX idx_appointments_doctor_time ON appointments (doctor_id, starts_at);
CREATE INDEX idx_appointments_request ON appointments (referral_request_id);
CREATE INDEX idx_audit_entity ON audit_logs (entity_type, entity_id, occurred_at DESC);

-- 7. Automatsko ažuriranje updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_patients_updated
BEFORE UPDATE ON patients FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_requests_updated
BEFORE UPDATE ON referral_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 8. Zapis statusa i audit za svaki status zahtjeva
CREATE OR REPLACE FUNCTION log_request_status_change()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO request_status_history(referral_request_id, old_status, new_status, changed_by, reason)
    VALUES (NEW.id, NULL, NEW.status, NEW.created_by, 'Kreiran kontrolni zahtjev');
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO request_status_history(referral_request_id, old_status, new_status, changed_by, reason)
    VALUES (NEW.id, OLD.status, NEW.status, NEW.created_by, 'Promjena statusa');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_request_status_history
AFTER INSERT OR UPDATE OF status ON referral_requests
FOR EACH ROW EXECUTE FUNCTION log_request_status_change();

-- 9. Proces: evidentiranje poziva i automatska promjena statusa
CREATE OR REPLACE FUNCTION register_call(
  p_request_id uuid,
  p_staff_id uuid,
  p_outcome text,
  p_note text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_call_id uuid;
  v_status text;
  v_count integer;
BEGIN
  IF p_outcome NOT IN ('javio_se_zakazati','nije_se_javio','broj_nije_dostupan',
                       'odgodio','odbio','trazi_ponovni_poziv','drugo') THEN
    RAISE EXCEPTION 'Nepoznat ishod poziva';
  END IF;

  INSERT INTO call_logs(referral_request_id, called_by, outcome, note)
  VALUES (p_request_id, p_staff_id, p_outcome, p_note)
  RETURNING id INTO v_call_id;

  SELECT count(*) INTO v_count
  FROM call_logs
  WHERE referral_request_id = p_request_id
    AND outcome IN ('nije_se_javio','broj_nije_dostupan');

  v_status := CASE
    WHEN p_outcome = 'javio_se_zakazati' THEN 'na_cekanju'
    WHEN p_outcome IN ('nije_se_javio','broj_nije_dostupan') AND v_count >= 2
      THEN 'vise_puta_pozvan_nije_se_javio'
    WHEN p_outcome IN ('nije_se_javio','broj_nije_dostupan')
      THEN 'pozvan_nije_se_javio'
    WHEN p_outcome IN ('odgodio','trazi_ponovni_poziv') THEN 'potrebno_ponovno_zakazivanje'
    ELSE 'na_cekanju'
  END;

  UPDATE referral_requests
  SET status = v_status, created_by = p_staff_id
  WHERE id = p_request_id;

  INSERT INTO audit_logs(actor_staff_id, action, entity_type, entity_id, details)
  VALUES (p_staff_id, 'CALL_RECORDED', 'referral_request', p_request_id,
          jsonb_build_object('outcome',p_outcome,'call_id',v_call_id));

  RETURN v_call_id;
END;
$$;

-- 10. Proces: zakazivanje termina. Exclusion constraint je završna zaštita
-- od duplog termina i kada dvije osobe pokušaju zakazati istovremeno.
CREATE OR REPLACE FUNCTION book_appointment(
  p_request_id uuid,
  p_doctor_id uuid,
  p_starts_at timestamptz,
  p_staff_id uuid
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_minutes integer;
  v_ends_at timestamptz;
  v_appointment_id uuid;
  v_room text;
BEGIN
  SELECT appointment_minutes, room INTO v_minutes, v_room
  FROM doctors WHERE id = p_doctor_id AND active = true;

  IF NOT FOUND THEN RAISE EXCEPTION 'Doktor nije pronađen ili nije aktivan'; END IF;

  v_ends_at := p_starts_at + make_interval(mins => v_minutes);

  IF EXISTS (
    SELECT 1 FROM schedule_blocks b
    WHERE b.doctor_id = p_doctor_id
      AND tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange(p_starts_at,v_ends_at,'[)')
  ) THEN
    RAISE EXCEPTION 'Termin je u blokiranom periodu';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM doctor_schedules s
    WHERE s.doctor_id = p_doctor_id AND s.active = true
      AND s.weekday = extract(isodow from p_starts_at)::int
      AND p_starts_at::date >= s.valid_from
      AND (s.valid_until IS NULL OR p_starts_at::date <= s.valid_until)
      AND p_starts_at::time >= s.starts_at
      AND v_ends_at::time <= s.ends_at
  ) THEN
    RAISE EXCEPTION 'Termin je izvan radnog rasporeda doktora';
  END IF;

  INSERT INTO appointments(referral_request_id,doctor_id,starts_at,ends_at,room,booked_by)
  VALUES (p_request_id,p_doctor_id,p_starts_at,v_ends_at,v_room,p_staff_id)
  RETURNING id INTO v_appointment_id;

  UPDATE referral_requests SET status='termin_zakazan', preferred_doctor_id=p_doctor_id
  WHERE id=p_request_id;

  INSERT INTO audit_logs(actor_staff_id,action,entity_type,entity_id,details)
  VALUES (p_staff_id,'APPOINTMENT_BOOKED','appointment',v_appointment_id,
          jsonb_build_object('request_id',p_request_id,'doctor_id',p_doctor_id,
                             'starts_at',p_starts_at,'ends_at',v_ends_at));

  RETURN v_appointment_id;
END;
$$;

-- 11. Proces: evidentiranje dolaska pacijenta
CREATE OR REPLACE FUNCTION mark_patient_arrived(
  p_appointment_id uuid,
  p_staff_id uuid
) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE appointments
  SET status='pacijent_stigao', arrived_at=now()
  WHERE id=p_appointment_id AND status='zakazan';

  IF NOT FOUND THEN RAISE EXCEPTION 'Termin nije pronađen ili nije u statusu zakazan'; END IF;

  INSERT INTO audit_logs(actor_staff_id,action,entity_type,entity_id)
  VALUES (p_staff_id,'PATIENT_ARRIVED','appointment',p_appointment_id);
END;
$$;

-- 12. Proces: završetak pregleda
CREATE OR REPLACE FUNCTION complete_appointment(
  p_appointment_id uuid,
  p_doctor_staff_id uuid,
  p_note text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_request_id uuid;
BEGIN
  UPDATE appointments
  SET status='obavljen', completed_at=now(), completion_note=p_note
  WHERE id=p_appointment_id AND status IN ('zakazan','pacijent_stigao','pregled_u_toku')
  RETURNING referral_request_id INTO v_request_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'Termin nije pronađen ili nije moguće završiti pregled'; END IF;

  UPDATE referral_requests SET status='pregled_obavljen'
  WHERE id=v_request_id;

  INSERT INTO audit_logs(actor_staff_id,action,entity_type,entity_id,details)
  VALUES (p_doctor_staff_id,'EXAM_COMPLETED','appointment',p_appointment_id,
          jsonb_build_object('request_id',v_request_id));
END;
$$;

-- 13. Proces: transfer zahtjeva između odjela; centralni profil pacijenta ostaje isti
CREATE OR REPLACE FUNCTION transfer_request(
  p_request_id uuid,
  p_to_department_id uuid,
  p_staff_id uuid,
  p_reason text
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_from uuid;
  v_transfer_id uuid;
BEGIN
  SELECT department_id INTO v_from FROM referral_requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Kontrolni zahtjev nije pronađen'; END IF;
  IF v_from = p_to_department_id THEN RAISE EXCEPTION 'Zahtjev je već u tom odjelu'; END IF;

  INSERT INTO request_transfers(referral_request_id,from_department_id,to_department_id,transferred_by,reason)
  VALUES (p_request_id,v_from,p_to_department_id,p_staff_id,p_reason)
  RETURNING id INTO v_transfer_id;

  UPDATE referral_requests SET department_id=p_to_department_id,status='na_cekanju'
  WHERE id=p_request_id;

  INSERT INTO audit_logs(actor_staff_id,action,entity_type,entity_id,details)
  VALUES (p_staff_id,'REQUEST_TRANSFERRED','referral_request',p_request_id,
          jsonb_build_object('from_department',v_from,'to_department',p_to_department_id,
                             'reason',p_reason,'transfer_id',v_transfer_id));
  RETURN v_transfer_id;
END;
$$;

-- 14. Početni skup uloga
INSERT INTO app_roles(code,label) VALUES
 ('admin','Administrator'),
 ('head_nurse','Glavna sestra'),
 ('clinic_head','Šef klinike'),
 ('nurse','Medicinska sestra'),
 ('doctor','Doktor')
ON CONFLICT (code) DO NOTHING;

-- 15. Simulirana organizacija UKC Tuzla (primjer za test; admin može dodati ostale jedinice)
INSERT INTO clinics(name,unit_type) VALUES
 ('Klinika za interne bolesti','klinika'),
 ('Klinika za hirurgiju','klinika'),
 ('Klinika za kardiovaskularnu hirurgiju','klinika'),
 ('Klinika za invazivnu kardiologiju','klinika'),
 ('Klinika za ortopediju i traumatologiju','klinika'),
 ('Klinika za neurohirurgiju','klinika'),
 ('Klinika za bolesti uha, grla i nosa i hirurgiju glave i vrata','klinika'),
 ('Klinika za plastičnu i maksilofacijalnu hirurgiju','klinika'),
 ('Klinika za očne bolesti','klinika'),
 ('Klinika za ginekologiju i akušerstvo','klinika'),
 ('Klinika za anesteziologiju i reanimatologiju','klinika'),
 ('Klinika za dječije bolesti','klinika'),
 ('Klinika za zarazne bolesti','klinika'),
 ('Klinika za neurologiju','klinika'),
 ('Klinika za psihijatriju','klinika'),
 ('Klinika za plućne bolesti','klinika'),
 ('Klinika za kožne bolesti','klinika'),
 ('Klinika za fizikalnu medicinu i rehabilitaciju','klinika'),
 ('Klinika za onkologiju i radioterapiju','klinika'),
 ('Klinika za radiologiju i nuklearnu medicinu','klinika'),
 ('Klinika za hematologiju i transplantaciju matičnih ćelija hematopoeze','klinika'),
 ('Klinika za urologiju','klinika'),
 ('Klinika za torakalnu hirurgiju','klinika'),
 ('Poliklinika za laboratorijsku dijagnostiku','poliklinika'),
 ('Poliklinika za transfuziologiju','poliklinika'),
 ('Zavod za kliničku farmakologiju','zavod'),
 ('Zavod za psihološku i socijalnu zaštitu','zavod'),
 ('Centar za palijativnu njegu i terapiju bola','centar'),
 ('Centar za rijetke bolesti','centar')
ON CONFLICT (name) DO NOTHING;

INSERT INTO departments(clinic_id,name)
SELECT c.id, x.department_name
FROM (VALUES
 ('Klinika za interne bolesti','Kardiološka ambulanta'),
 ('Klinika za interne bolesti','Endokrinološka ambulanta'),
 ('Klinika za neurologiju','Opća neurološka ambulanta'),
 ('Klinika za ortopediju i traumatologiju','Ortopedska ambulanta'),
 ('Klinika za očne bolesti','Opća oftalmološka ambulanta')
) AS x(clinic_name,department_name)
JOIN clinics c ON c.name=x.clinic_name
ON CONFLICT (clinic_id,name) DO NOTHING;

INSERT INTO specialties(name) VALUES
 ('Kardiologija'),('Endokrinologija'),('Neurologija'),('Ortopedija'),('Oftalmologija')
ON CONFLICT (name) DO NOTHING;

-- Izmišljeno osoblje: demo nalozi nemaju lozinke niti stvarne identitete.
WITH demo AS (
 SELECT * FROM (VALUES
  ('Amina','Hadžić','head_nurse','Klinika za interne bolesti','Kardiološka ambulanta'),
  ('Lejla','Karić','nurse','Klinika za interne bolesti','Kardiološka ambulanta'),
  ('Emir','Softić','doctor','Klinika za interne bolesti','Kardiološka ambulanta'),
  ('Adnan','Mujkić','doctor','Klinika za neurologiju','Opća neurološka ambulanta'),
  ('Selma','Delić','nurse','Klinika za neurologiju','Opća neurološka ambulanta'),
  ('Mirza','Osmić','doctor','Klinika za ortopediju i traumatologiju','Ortopedska ambulanta'),
  ('Nina','Jahić','admin',NULL,NULL)
 ) AS d(first_name,last_name,role_code,clinic_name,department_name)
)
INSERT INTO staff(first_name,last_name,role_id,clinic_id,department_id)
SELECT d.first_name,d.last_name,r.id,c.id,dep.id
FROM demo d
JOIN app_roles r ON r.code=d.role_code
LEFT JOIN clinics c ON c.name=d.clinic_name
LEFT JOIN departments dep ON dep.clinic_id=c.id AND dep.name=d.department_name
WHERE NOT EXISTS (
 SELECT 1 FROM staff s WHERE s.first_name=d.first_name AND s.last_name=d.last_name
);

INSERT INTO doctors(staff_id,specialty_id,room,appointment_minutes)
SELECT s.id,sp.id,
 CASE s.last_name WHEN 'Softić' THEN 'Ambulanta 12'
                  WHEN 'Mujkić' THEN 'Ambulanta 5'
                  WHEN 'Osmić' THEN 'Ambulanta 8' END,
 20
FROM staff s
JOIN specialties sp ON sp.name = CASE s.last_name
 WHEN 'Softić' THEN 'Kardiologija'
 WHEN 'Mujkić' THEN 'Neurologija'
 WHEN 'Osmić' THEN 'Ortopedija' END
WHERE s.last_name IN ('Softić','Mujkić','Osmić')
ON CONFLICT (staff_id) DO NOTHING;

-- Radno vrijeme demo doktora: pon-pet 08:00-14:00
INSERT INTO doctor_schedules(doctor_id,weekday,starts_at,ends_at)
SELECT d.id,day_no,'08:00','14:00'
FROM doctors d CROSS JOIN generate_series(1,5) AS day_no
WHERE NOT EXISTS (
 SELECT 1 FROM doctor_schedules s WHERE s.doctor_id=d.id AND s.weekday=day_no
);

-- Fiktivni pacijenti. Brojevi su demo oznake, ne stvarni identifikatori.
INSERT INTO patients(patient_no,first_name,last_name,phone,admin_note) VALUES
 ('DEMO-0001','Amar','Hodžić','060-000-0101','SIMULIRANI PODATAK'),
 ('DEMO-0002','Emina','Selimović','060-000-0102','SIMULIRANI PODATAK'),
 ('DEMO-0003','Tarik','Mehić','060-000-0103','SIMULIRANI PODATAK'),
 ('DEMO-0004','Una','Begić','060-000-0104','SIMULIRANI PODATAK'),
 ('DEMO-0005','Haris','Džafić','060-000-0105','SIMULIRANI PODATAK')
ON CONFLICT (patient_no) DO NOTHING;

-- Kontrolni zahtjevi: jedan pacijent može imati više nezavisnih zahtjeva.
INSERT INTO referral_requests(patient_id,clinic_id,department_id,specialty_id,referral_required,
                              referral_issued,status,request_note,created_by)
SELECT p.id,c.id,dep.id,sp.id,true,true,x.status,'DEMO – simulirani kontrolni zahtjev',s.id
FROM (VALUES
 ('DEMO-0001','Klinika za interne bolesti','Kardiološka ambulanta','Kardiologija','na_cekanju','Lejla','Karić'),
 ('DEMO-0002','Klinika za neurologiju','Opća neurološka ambulanta','Neurologija','pozvan_nije_se_javio','Selma','Delić'),
 ('DEMO-0003','Klinika za ortopediju i traumatologiju','Ortopedska ambulanta','Ortopedija','na_cekanju','Lejla','Karić'),
 ('DEMO-0001','Klinika za neurologiju','Opća neurološka ambulanta','Neurologija','na_cekanju','Selma','Delić'),
 ('DEMO-0004','Klinika za interne bolesti','Endokrinološka ambulanta','Endokrinologija','na_cekanju','Lejla','Karić')
) AS x(patient_no,clinic_name,department_name,specialty_name,status,nurse_first,nurse_last)
JOIN patients p ON p.patient_no=x.patient_no
JOIN clinics c ON c.name=x.clinic_name
JOIN departments dep ON dep.clinic_id=c.id AND dep.name=x.department_name
JOIN specialties sp ON sp.name=x.specialty_name
JOIN staff s ON s.first_name=x.nurse_first AND s.last_name=x.nurse_last
WHERE NOT EXISTS (
 SELECT 1 FROM referral_requests rr
 WHERE rr.patient_id=p.id AND rr.department_id=dep.id AND rr.request_note='DEMO – simulirani kontrolni zahtjev'
);

INSERT INTO app_settings(key,value) VALUES
 ('institution',jsonb_build_object('name','UKC Tuzla – Gradina','demo_mode',true)),
 ('default_appointment_minutes','20'::jsonb),
 ('patient_identifier_policy',jsonb_build_object('jmbg_optional',true,'collect_only_if_approved',true))
ON CONFLICT (key) DO NOTHING;

COMMIT;

-- VAŽNO PRIJE PRODUKCIJE:
-- 1) Povezati prijavu (npr. Auth0/Clerk) i auth_subject sa staff zapisom.
-- 2) Implementirati provjeru ovlaštenja na backendu za SVAKI endpoint i funkciju.
-- 3) Dodati PostgreSQL RLS politike nakon potvrde modela prijave i tenant/odjel pristupa.
-- 4) Ne izlagati DATABASE_URL klijentu; koristiti samo server-side.
-- 5) Enkriptovati identifikatore osjetljivih podataka, ograničiti pristup, auditovati čitanje
--    i izmjene, definisati rokove čuvanja, backup i proceduru povrata.
-- 6) Provjeriti pravni osnov i usklađenost sa propisima o zaštiti ličnih podataka u BiH.
-- 7) Demo imena i telefoni su izmišljeni i služe isključivo za testiranje.
