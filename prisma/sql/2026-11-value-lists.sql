-- Liste valori centrali (picklist) e protezione del ruolo Admin. Idempotente.
-- Compatibile col codice attuale: la tabella "ContactRole" resta (non piu' usata) e si elimina in una pulizia successiva.

CREATE TABLE IF NOT EXISTS "ValueList" (
  "id"          TEXT PRIMARY KEY,
  "key"         TEXT NOT NULL UNIQUE,
  "name"        TEXT NOT NULL,
  "description" TEXT,
  "isSystem"    BOOLEAN NOT NULL DEFAULT false,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ValueListItem" (
  "id"        TEXT PRIMARY KEY,
  "listId"    TEXT NOT NULL REFERENCES "ValueList"("id") ON DELETE CASCADE,
  "code"      TEXT NOT NULL,
  "position"  INTEGER NOT NULL DEFAULT 0,
  "active"    BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("listId", "code")
);
CREATE INDEX IF NOT EXISTS "ValueListItem_listId_position_idx" ON "ValueListItem"("listId", "position");

CREATE TABLE IF NOT EXISTS "ValueListItemLabel" (
  "id"     TEXT PRIMARY KEY,
  "itemId" TEXT NOT NULL REFERENCES "ValueListItem"("id") ON DELETE CASCADE,
  "lang"   TEXT NOT NULL,
  "label"  TEXT NOT NULL,
  UNIQUE ("itemId", "lang")
);

ALTER TABLE "ValueList" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ValueListItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ValueListItemLabel" ENABLE ROW LEVEL SECURITY;

-- Lista "Ruolo del contatto": le voci prendono gli stessi id dei vecchi ruoli, cosi' i contatti esistenti restano collegati.
INSERT INTO "ValueList" ("id","key","name","description","isSystem")
VALUES ('vl_contact_role','contact_role','Ruolo del contatto','Ruoli che un contatto puo'' avere nell''azienda cliente',true)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "ValueListItem" ("id","listId","code","position")
SELECT cr."id", 'vl_contact_role', cr."name", cr."position" * 10
FROM "ContactRole" cr
WHERE EXISTS (SELECT 1 FROM "ValueList" WHERE "id" = 'vl_contact_role')
ON CONFLICT DO NOTHING;

INSERT INTO "ValueListItemLabel" ("id","itemId","lang","label")
SELECT 'vll_' || cr."id", cr."id", 'it', cr."name"
FROM "ContactRole" cr
WHERE EXISTS (SELECT 1 FROM "ValueListItem" WHERE "id" = cr."id")
ON CONFLICT DO NOTHING;

-- il ruolo del contatto ora punta a una voce della lista (stessi id, quindi nessun dato da spostare)
ALTER TABLE "Contact" DROP CONSTRAINT IF EXISTS "Contact_roleId_fkey";
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "ValueListItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Lista "Settore del cliente": i clienti salvano il codice (GPS, TMT, ...), che resta uguale.
INSERT INTO "ValueList" ("id","key","name","description","isSystem")
VALUES ('vl_client_industry','client_industry','Settore del cliente','Settore (industry) tra cui scegliere nei clienti',true)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "ValueListItem" ("id","listId","code","position") VALUES
  ('vli_ind_gps','vl_client_industry','GPS',10),
  ('vli_ind_tmt','vl_client_industry','TMT',20),
  ('vli_ind_eri','vl_client_industry','ER&I',30),
  ('vli_ind_fsi','vl_client_industry','FSI',40),
  ('vli_ind_cons','vl_client_industry','CONS',50)
ON CONFLICT DO NOTHING;

INSERT INTO "ValueListItemLabel" ("id","itemId","lang","label") VALUES
  ('vll_ind_gps','vli_ind_gps','it','GPS'),
  ('vll_ind_tmt','vli_ind_tmt','it','TMT'),
  ('vll_ind_eri','vli_ind_eri','it','ER&I'),
  ('vll_ind_fsi','vli_ind_fsi','it','FSI'),
  ('vll_ind_cons','vli_ind_cons','it','CONS')
ON CONFLICT DO NOTHING;

-- Ruolo aziendale Admin protetto (la radice dell'albero): non si elimina.
ALTER TABLE "OrgRole" ADD COLUMN IF NOT EXISTS "isProtected" BOOLEAN NOT NULL DEFAULT false;
UPDATE "OrgRole" SET "isProtected" = true WHERE "parentId" IS NULL AND lower("name") = 'admin';
