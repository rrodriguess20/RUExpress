-- =============================================================================
-- Migration 009 - Reserva expirada
-- Reservas cujo bloco ja terminou passam a ser EXPIRADA (nao podem mais entrar).
-- Idempotente: IF NOT EXISTS evita erro se o valor ja existir.
-- =============================================================================

ALTER TYPE public.status_reserva ADD VALUE IF NOT EXISTS 'EXPIRADA';
