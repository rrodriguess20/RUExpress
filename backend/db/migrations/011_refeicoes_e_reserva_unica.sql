-- =============================================================================
-- Migration 011 - Tres refeicoes por dia e uma reserva ativa por refeicao (RF006)
--
-- Cada bloco de horario passa a pertencer a uma refeicao: MERENDA_MANHA, ALMOCO
-- ou MERENDA_TARDE. Blocos ja existentes viram ALMOCO. A reserva guarda a
-- refeicao do seu bloco, e um indice unico parcial garante no banco que o aluno
-- tenha no maximo UMA reserva ativa por refeicao por dia, mesmo com requisicoes
-- simultaneas.
--
-- Depende do valor UTILIZADA no enum status_reserva (migration 009): rode a 009
-- antes, em execucao separada. Idempotente: pode rodar mais de uma vez.
-- =============================================================================

ALTER TABLE public.blocos_horario
  ADD COLUMN IF NOT EXISTS refeicao character varying NOT NULL DEFAULT 'ALMOCO';

DO $$ BEGIN
  ALTER TABLE public.blocos_horario
    ADD CONSTRAINT blocos_horario_refeicao_check CHECK (refeicao IN ('MERENDA_MANHA', 'ALMOCO', 'MERENDA_TARDE'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.reservas ADD COLUMN IF NOT EXISTS refeicao character varying;

-- Reservas antigas herdam a refeicao do bloco
UPDATE public.reservas r SET refeicao = b.refeicao
  FROM public.blocos_horario b
 WHERE b.id = r.bloco_id AND r.refeicao IS NULL;

ALTER TABLE public.reservas ALTER COLUMN refeicao SET NOT NULL;

DO $$ BEGIN
  ALTER TABLE public.reservas
    ADD CONSTRAINT reservas_refeicao_check CHECK (refeicao IN ('MERENDA_MANHA', 'ALMOCO', 'MERENDA_TARDE'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.reservas
     WHERE status IN ('CONFIRMADA', 'UTILIZADA')
     GROUP BY usuario_id, cardapio_id, refeicao HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Existem alunos com mais de uma reserva ativa na mesma refeicao do mesmo dia. Cancele as duplicadas antes de rodar esta migration.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS reservas_ativa_por_usuario_dia_refeicao
  ON public.reservas (usuario_id, cardapio_id, refeicao)
  WHERE status IN ('CONFIRMADA', 'UTILIZADA');

CREATE INDEX IF NOT EXISTS idx_blocos_refeicao ON public.blocos_horario (refeicao, horario_inicio);
