-- =============================================================================
-- Migration 008 - E-mail em minusculas e unico ignorando maiusculas
-- Antes de rodar: a verificacao abaixo aborta se houver e-mails repetidos
-- (ignorando maiusculas). Idempotente.
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.usuarios GROUP BY lower(email) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Existem e-mails repetidos (ignorando maiusculas). Resolva antes de rodar esta migration.';
  END IF;
END $$;

UPDATE public.usuarios SET email = lower(trim(email)) WHERE email <> lower(trim(email));

CREATE UNIQUE INDEX IF NOT EXISTS usuarios_email_lower_key ON public.usuarios (lower(email));
