-- Contatti dei clienti. Solo aggiunte, idempotente (si puo' rilanciare senza danni).

CREATE TABLE IF NOT EXISTS "ContactRole" (
  "id"        TEXT PRIMARY KEY,
  "name"      TEXT NOT NULL UNIQUE,
  "position"  INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Contact" (
  "id"          TEXT PRIMARY KEY,
  "firstName"   TEXT NOT NULL,
  "lastName"    TEXT NOT NULL,
  "email"       TEXT,
  "phone"       TEXT,
  "taxCode"     TEXT,
  "address"     TEXT,
  "country"     TEXT,
  "province"    TEXT,
  "city"        TEXT,
  "isPrimary"   BOOLEAN NOT NULL DEFAULT false,
  "roleId"      TEXT REFERENCES "ContactRole"("id") ON DELETE SET NULL,
  "clientId"    TEXT NOT NULL REFERENCES "Client"("id") ON DELETE CASCADE,
  "createdById" TEXT REFERENCES "User"("id") ON DELETE SET NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "Contact_clientId_idx" ON "Contact"("clientId");
-- un solo contatto principale per cliente
CREATE UNIQUE INDEX IF NOT EXISTS "Contact_one_primary_per_client" ON "Contact"("clientId") WHERE "isPrimary";

ALTER TABLE "Task"    ADD COLUMN IF NOT EXISTS "contactId" TEXT REFERENCES "Contact"("id") ON DELETE SET NULL;
ALTER TABLE "Subtask" ADD COLUMN IF NOT EXISTS "contactId" TEXT REFERENCES "Contact"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "Task_contactId_idx" ON "Task"("contactId");
CREATE INDEX IF NOT EXISTS "Subtask_contactId_idx" ON "Subtask"("contactId");

-- Visibilita' dei contatti per ruolo aziendale: parent (come il cliente) | all | mine
ALTER TABLE "OrgRole" ADD COLUMN IF NOT EXISTS "contactVisibility" TEXT NOT NULL DEFAULT 'parent';

-- Come le altre tabelle dell'app: RLS attiva, accesso solo dal server.
ALTER TABLE "ContactRole" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Contact" ENABLE ROW LEVEL SECURITY;

-- Ruoli di contatto di partenza (modificabili dagli amministratori)
INSERT INTO "ContactRole" ("id","name","position") VALUES
  ('cr_referente','Referente',1),
  ('cr_decisore','Decisore',2),
  ('cr_amministrazione','Amministrazione',3),
  ('cr_tecnico','Tecnico',4)
ON CONFLICT ("name") DO NOTHING;
