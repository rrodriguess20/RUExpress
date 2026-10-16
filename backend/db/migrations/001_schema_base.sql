-- =============================================================================
-- Migration 001 - Schema base do RU Express
-- Reproduz o schema ja existente no projeto de forma
-- executavel. Se as tabelas/tipos JA EXISTEM no seu Supabase, pule este
-- arquivo e rode so o 002_ajustes.sql.
-- =============================================================================

-- Tipos enumerados (USER-DEFINED no schema original).
-- Valores assumidos a partir do contexto do projeto (3 perfis de usuario:
-- aluno, cozinha, portaria) e do RF010/RF016 (reserva pode ser cancelada).
-- Se os tipos ja existirem no seu banco com valores diferentes, ajuste aqui
-- antes de rodar, ou me diga os valores reais que eu adapto o codigo.
DO $$ BEGIN
  CREATE TYPE tipo_usuario AS ENUM ('ALUNO', 'COZINHA', 'PORTARIA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE status_reserva AS ENUM ('CONFIRMADA', 'CANCELADA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.usuarios (
  id serial PRIMARY KEY,
  nome character varying NOT NULL,
  email character varying NOT NULL UNIQUE,
  senha_hash character varying NOT NULL,
  tipo tipo_usuario NOT NULL DEFAULT 'ALUNO',
  criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.cardapios (
  id serial PRIMARY KEY,
  data date NOT NULL UNIQUE,
  descricao text NOT NULL,
  criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.blocos_horario (
  id serial PRIMARY KEY,
  titulo character varying NOT NULL,
  horario_inicio time without time zone NOT NULL,
  horario_fim time without time zone NOT NULL,
  capacidade_maxima integer NOT NULL CHECK (capacidade_maxima > 0),
  ativo boolean DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.reservas (
  id serial PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES public.usuarios(id),
  bloco_id integer NOT NULL REFERENCES public.blocos_horario(id),
  cardapio_id integer NOT NULL REFERENCES public.cardapios(id),
  status status_reserva NOT NULL DEFAULT 'CONFIRMADA',
  codigo_qr text UNIQUE,
  criado_em timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.controle_fluxo (
  id serial PRIMARY KEY,
  reserva_id integer NOT NULL UNIQUE REFERENCES public.reservas(id),
  check_in timestamp with time zone,
  check_out timestamp with time zone,
  validado_por integer REFERENCES public.usuarios(id)
);
