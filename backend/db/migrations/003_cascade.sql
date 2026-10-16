-- =============================================================================
-- Migration 003 - Cascata de exclusao para o RF022 (zerar o dia)
-- Sem isso, apagar um cardapio (para "zerar o dia") falha com erro de FK
-- enquanto houver reservas vinculadas a ele. Cobre os dois nomes possiveis
-- de constraint (o nome original do schema enviado e o nome automatico que
-- o Postgres gera quando a tabela e criada sem CONSTRAINT nomeada).
-- =============================================================================

ALTER TABLE public.reservas DROP CONSTRAINT IF EXISTS fk_reserva_cardapio;
ALTER TABLE public.reservas DROP CONSTRAINT IF EXISTS reservas_cardapio_id_fkey;
ALTER TABLE public.reservas
  ADD CONSTRAINT fk_reserva_cardapio FOREIGN KEY (cardapio_id)
  REFERENCES public.cardapios(id) ON DELETE CASCADE;

ALTER TABLE public.controle_fluxo DROP CONSTRAINT IF EXISTS fk_fluxo_reserva;
ALTER TABLE public.controle_fluxo DROP CONSTRAINT IF EXISTS controle_fluxo_reserva_id_fkey;
ALTER TABLE public.controle_fluxo
  ADD CONSTRAINT fk_fluxo_reserva FOREIGN KEY (reserva_id)
  REFERENCES public.reservas(id) ON DELETE CASCADE;
