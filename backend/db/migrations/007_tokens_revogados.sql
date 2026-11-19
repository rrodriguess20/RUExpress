-- =============================================================================
-- Migration 007 - Revogacao de tokens (logout)
-- Cada token de login recebe um jti; o logout grava o jti aqui e a API recusa
-- o token ate a data de expiracao original. Idempotente.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.tokens_revogados (
  jti character varying PRIMARY KEY,
  revogado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
  expira_em timestamp with time zone NOT NULL
);
