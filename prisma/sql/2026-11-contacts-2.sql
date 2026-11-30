-- Contatti: cliente facoltativo e campo note. Idempotente.
ALTER TABLE "Contact" ALTER COLUMN "clientId" DROP NOT NULL;
ALTER TABLE "Contact" ADD COLUMN IF NOT EXISTS "notes" TEXT;
