'use strict';

const QRCode = require('qrcode');

/**
 * RF007 - gera a imagem do QR Code (PNG em data URL) que contem o codigo da reserva.
 * O QR guarda apenas o codigo unico (codigo_qr); os dados do aluno ficam no servidor.
 */
function gerarQrCodeDataUrl(codigo) {
  return QRCode.toDataURL(String(codigo), { errorCorrectionLevel: 'M', margin: 2, width: 280 });
}

module.exports = { gerarQrCodeDataUrl };
