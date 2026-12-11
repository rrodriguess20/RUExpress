-- =============================================================================
-- Migration 012 - Cardapio semanal por refeicao e opcao vegetariana (RF001/RF020)
--
-- * Entra a refeicao JANTAR.
-- * configuracao_refeicoes: quais refeicoes o RU serve e se aceitam opcao vegetariana.
-- * cardapios passa a ser um por (data, tipo_refeicao); os existentes viram ALMOCO.
-- * reservas aponta para o cardapio da sua refeicao e guarda a escolha vegetariana.
--
-- Depende da 011. Idempotente: pode rodar mais de uma vez. Nao apaga dados.
-- =============================================================================

-- ---------- Refeicao JANTAR nos blocos e nas reservas ----------
ALTER TABLE public.blocos_horario DROP CONSTRAINT IF EXISTS blocos_horario_refeicao_check;
ALTER TABLE public.blocos_horario
  ADD CONSTRAINT blocos_horario_refeicao_check CHECK (refeicao IN ('MERENDA_MANHA', 'ALMOCO', 'MERENDA_TARDE', 'JANTAR'));

ALTER TABLE public.reservas DROP CONSTRAINT IF EXISTS reservas_refeicao_check;
ALTER TABLE public.reservas
  ADD CONSTRAINT reservas_refeicao_check CHECK (refeicao IN ('MERENDA_MANHA', 'ALMOCO', 'MERENDA_TARDE', 'JANTAR'));

-- ---------- Configuracao das refeicoes ----------
CREATE TABLE IF NOT EXISTS public.configuracao_refeicoes (
  tipo_refeicao      character varying PRIMARY KEY
                     CHECK (tipo_refeicao IN ('MERENDA_MANHA', 'ALMOCO', 'MERENDA_TARDE', 'JANTAR')),
  titulo             character varying NOT NULL,
  ativo              boolean NOT NULL DEFAULT false,
  aceita_vegetariano boolean NOT NULL DEFAULT true,
  ordem              integer NOT NULL,
  atualizado_em      timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);

-- ALMOCO nasce ativo; as demais so se ja houver blocos ativos delas (para nada sumir)
INSERT INTO public.configuracao_refeicoes (tipo_refeicao, titulo, ativo, ordem)
SELECT v.tipo, v.titulo,
       v.tipo = 'ALMOCO' OR EXISTS (SELECT 1 FROM public.blocos_horario b WHERE b.refeicao = v.tipo AND b.ativo),
       v.ordem
  FROM (VALUES ('MERENDA_MANHA', 'Merenda da manhã', 1),
               ('ALMOCO',        'Almoço',           2),
               ('MERENDA_TARDE', 'Merenda da tarde', 3),
               ('JANTAR',        'Janta',            4)) AS v(tipo, titulo, ordem)
ON CONFLICT (tipo_refeicao) DO NOTHING;

-- ---------- Cardapios por (data, refeicao) ----------
ALTER TABLE public.cardapios ADD COLUMN IF NOT EXISTS tipo_refeicao character varying NOT NULL DEFAULT 'ALMOCO';
ALTER TABLE public.cardapios ADD COLUMN IF NOT EXISTS tem_opcao_vegetariana boolean NOT NULL DEFAULT false;
ALTER TABLE public.cardapios ADD COLUMN IF NOT EXISTS prato_vegetariano text;

ALTER TABLE public.cardapios DROP CONSTRAINT IF EXISTS cardapios_tipo_refeicao_check;
ALTER TABLE public.cardapios
  ADD CONSTRAINT cardapios_tipo_refeicao_check CHECK (tipo_refeicao IN ('MERENDA_MANHA', 'ALMOCO', 'MERENDA_TARDE', 'JANTAR'));

-- Remove a unicidade antiga so por data (qualquer que seja o nome dela)
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT con.conname
      FROM pg_constraint con
     WHERE con.conrelid = 'public.cardapios'::regclass AND con.contype = 'u'
       AND (SELECT array_agg(a.attname::text) FROM pg_attribute a
             WHERE a.attrelid = con.conrelid AND a.attnum = ANY (con.conkey)) = ARRAY['data']
  LOOP
    EXECUTE format('ALTER TABLE public.cardapios DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

DO $$ BEGIN
  ALTER TABLE public.cardapios ADD CONSTRAINT cardapios_data_tipo_key UNIQUE (data, tipo_refeicao);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

-- A opcao vegetariana em texto (migration 006) vira o par booleano + prato
UPDATE public.cardapios
   SET tem_opcao_vegetariana = true, prato_vegetariano = opcao_vegetariana
 WHERE prato_vegetariano IS NULL AND btrim(coalesce(opcao_vegetariana, '')) <> '';

-- ---------- Reservas ----------
ALTER TABLE public.reservas ADD COLUMN IF NOT EXISTS opcao_vegetariana boolean NOT NULL DEFAULT false;

-- Reservas de outras refeicoes ganham o cardapio da sua refeicao (copia do cardapio do dia)
INSERT INTO public.cardapios (data, tipo_refeicao, descricao, prato_principal, acompanhamento, bebida,
                              opcao_vegetariana, tem_opcao_vegetariana, prato_vegetariano)
SELECT DISTINCT ON (c.data, r.refeicao)
       c.data, r.refeicao, c.descricao, c.prato_principal, c.acompanhamento, c.bebida,
       c.opcao_vegetariana, c.tem_opcao_vegetariana, c.prato_vegetariano
  FROM public.reservas r
  JOIN public.cardapios c ON c.id = r.cardapio_id
 WHERE r.refeicao <> c.tipo_refeicao
ON CONFLICT (data, tipo_refeicao) DO NOTHING;

UPDATE public.reservas r
   SET cardapio_id = novo.id
  FROM public.cardapios atual, public.cardapios novo
 WHERE atual.id = r.cardapio_id AND r.refeicao <> atual.tipo_refeicao
   AND novo.data = atual.data AND novo.tipo_refeicao = r.refeicao;

-- tipo_refeicao da reserva passa a refletir a refeicao (antes: texto livre 'padrao'/'almoco')
UPDATE public.reservas SET tipo_refeicao = refeicao WHERE tipo_refeicao IS DISTINCT FROM refeicao;
