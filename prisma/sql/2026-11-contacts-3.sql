-- Contatti: stato (attivo | inattivo). Idempotente.
ALTER TABLE "Contact" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'attivo';
