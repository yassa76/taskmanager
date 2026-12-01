-- Un solo modello per le tendine: anche il settore del cliente punta a una voce della lista (come il ruolo del contatto).
-- Idempotente. La colonna "industry" (testo) resta, non piu' letta dal codice, e si elimina in una pulizia successiva;
-- rilanciare questo file ricopia i settori dei clienti che ancora non hanno il collegamento.

ALTER TABLE "Client" ADD COLUMN IF NOT EXISTS "industryId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Client_industryId_fkey') THEN
    ALTER TABLE "Client" ADD CONSTRAINT "Client_industryId_fkey" FOREIGN KEY ("industryId") REFERENCES "ValueListItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Client_industryId_idx" ON "Client"("industryId");

UPDATE "Client" c
SET "industryId" = i."id"
FROM "ValueListItem" i
JOIN "ValueList" l ON l."id" = i."listId" AND l."key" = 'client_industry'
WHERE c."industryId" IS NULL AND c."industry" IS NOT NULL AND c."industry" = i."code";
