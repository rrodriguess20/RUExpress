-- =============================================================================
-- Migration 005 - Configuracoes ajustaveis pela cozinha
-- Guarda a antecedencia minima para reservar (em minutos antes do inicio do
-- bloco). Padrao: 1440 (24 h). E idempotente: pode rodar mais de uma vez.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.configuracoes (
  chave character varying PRIMARY KEY,
  valor text NOT NULL,
  atualizado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO public.configuracoes (chave, valor)
VALUES ('antecedencia_reserva_minutos', '1440')
ON CONFLICT (chave) DO NOTHING;
