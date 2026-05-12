const QRCode = require('qrcode');

class QRService {
  constructor() {
    // Don't read from env in constructor - it may not be initialized yet
    // Read dynamically in methods instead
  }

  buildCzechQRPayment({ amount, variableSymbol, note = 'SNACKBAR', bankAccount = process.env.BANK_ACCOUNT_NUMBER || '', currency = 'CZK' }) {
    const normalizedAccount = String(bankAccount || '').trim().replace(/\s+/g, '');
    const normalizedVariableSymbol = String(variableSymbol || '').trim();
    const normalizedNote = String(note || 'SNACKBAR').trim() || 'SNACKBAR';
    const numericAmount = Number(amount || 0);

    if (!normalizedAccount) {
      throw new Error('BANK_ACCOUNT_NUMBER is not configured');
    }

    if (!normalizedVariableSymbol) {
      throw new Error('Variable symbol is required for QR payment generation');
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error('Amount must be a positive number');
    }

    return `SPD*1.0*ACC:${normalizedAccount}*AM:${numericAmount.toFixed(2)}*CC:${currency}*MSG:${normalizedNote}*X-VS:${normalizedVariableSymbol}`;
  }

  async generateQRCodeImage(qrData) {
    try {
      const qrCodeDataURL = await QRCode.toDataURL(qrData, {
        errorCorrectionLevel: 'M',
        type: 'image/png',
        width: 256,
        margin: 2
      });
      return qrCodeDataURL;
    } catch (error) {
      console.error('QR code generation error:', error);
      throw error;
    }
  }

  async generatePaymentQR({ amount, variableSymbol, note, bankAccount, currency } = {}) {
    const qrData = this.buildCzechQRPayment({ amount, variableSymbol, note, bankAccount, currency });
    const qrImage = await this.generateQRCodeImage(qrData);

    return {
      qrData,
      qrImage,
      variableSymbol,
      amount: Number(amount || 0),
      note: String(note || 'SNACKBAR').trim() || 'SNACKBAR',
      bankAccount: String(bankAccount || process.env.BANK_ACCOUNT_NUMBER || '').trim().replace(/\s+/g, ''),
      currency: currency || 'CZK'
    };
  }
}

module.exports = new QRService();