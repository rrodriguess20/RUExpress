-- =============================================================================
-- Migration 004 - Novos campos do cardapio (prato principal, acompanhamento, bebida)
-- O Supabase do time JA TEM estas colunas (foram criadas la), entao NAO e
-- necessario rodar este arquivo la. Ele existe para quem recria o banco do
-- zero (001 -> 002 -> 003 -> 004) ou usa um Postgres local para testes.
-- E idempotente (IF NOT EXISTS): rodar duas vezes nao causa erro.
-- `descricao` continua NOT NULL, como no schema atual.
-- =============================================================================

ALTER TABLE public.cardapios ADD COLUMN IF NOT EXISTS prato_principal text;
ALTER TABLE public.cardapios ADD COLUMN IF NOT EXISTS acompanhamento text;
ALTER TABLE public.cardapios ADD COLUMN IF NOT EXISTS bebida text;
