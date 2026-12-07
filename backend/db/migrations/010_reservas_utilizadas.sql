-- =============================================================================
-- Migration 010 - Reservas com entrada registrada passam a UTILIZADA
-- Corrige os registros antigos: se ha check-in, a reserva foi utilizada,
-- mesmo que tenha ficado como CONFIRMADA ou EXPIRADA. Idempotente.
-- =============================================================================

UPDATE public.reservas r
   SET status = 'UTILIZADA'
  FROM public.controle_fluxo cf
 WHERE cf.reserva_id = r.id
   AND cf.check_in IS NOT NULL
   AND r.status IN ('CONFIRMADA', 'EXPIRADA');
