'use strict';

const { DomainError, CredenciaisInvalidasError } = require('../../domain/errors/DomainErrors');

const MAPA_STATUS = {
  BLOCO_NAO_ENCONTRADO: 404,
  RESERVA_NAO_ENCONTRADA: 404,
  BLOCO_LOTADO: 409,
  BLOCO_ENCERRADO: 409,
  RESERVA_JA_EXISTE: 409,
  CODIGO_INVALIDO: 422,
};