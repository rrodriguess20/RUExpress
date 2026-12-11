-- =============================================================================
-- Migration 009 - Reserva expirada
-- Reservas cujo bloco ja terminou passam a ser EXPIRADA (nao podem mais entrar).
-- Idempotente: IF NOT EXISTS evita erro se o valor ja existir.
-- =============================================================================

ALTER TYPE public.status_reserva ADD VALUE IF NOT EXISTS 'EXPIRADA';

-- UTILIZADA (reserva com entrada registrada) e usada pela migration 010 e pela portaria.
-- Sem esta linha, um banco novo falha na 010 com "invalid input value for enum status_reserva".
ALTER TYPE public.status_reserva ADD VALUE IF NOT EXISTS 'UTILIZADA';
