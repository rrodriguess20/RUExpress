-- =============================================================================
-- Migration 002 - Ajustes necessarios para cobrir os requisitos (RF004, RF019)
-- Schema original nao previa "tipo de refeicao" escolhido pelo aluno nem uma
-- forma de marcar uma reserva como "encaixe" (RF019). Rode depois do 001.
-- =============================================================================

ALTER TABLE public.reservas
  ADD COLUMN IF NOT EXISTS tipo_refeicao character varying NOT NULL DEFAULT 'padrao';

ALTER TABLE public.reservas
  ADD COLUMN IF NOT EXISTS via_encaixe boolean NOT NULL DEFAULT false;

-- Indices de apoio as consultas mais frequentes da API
CREATE INDEX IF NOT EXISTS idx_reservas_cardapio ON public.reservas (cardapio_id);
CREATE INDEX IF NOT EXISTS idx_reservas_bloco ON public.reservas (bloco_id);
CREATE INDEX IF NOT EXISTS idx_reservas_usuario_cardapio ON public.reservas (usuario_id, cardapio_id);
