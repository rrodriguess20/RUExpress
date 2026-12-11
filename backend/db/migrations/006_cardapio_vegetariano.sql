-- =============================================================================
-- Migration 006 - Opcao vegetariana do cardapio (RF020)
-- Idempotente: pode rodar mais de uma vez.
-- =============================================================================

ALTER TABLE public.cardapios ADD COLUMN IF NOT EXISTS opcao_vegetariana text;
