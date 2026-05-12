const axios = require('axios');

class BankService {
  constructor() {
    this.baseURL = process.env.BANK_API_URL;
    this.apiKey = process.env.BANK_API_KEY;
    this.accountNumber = process.env.BANK_ACCOUNT_NUMBER;

    this.client = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      }
    });
  }

  async checkPayments(since = null) {
    try {
      const params = since ? { since } : {};
      const response = await this.client.get('/transactions', { params });
      return response.data.transactions || [];
    } catch (error) {
      console.error('Bank API check payments error:', error.response?.data || error.message);
      throw error;
    }
  }

  async getTransaction(transactionId) {
    try {
      const response = await this.client.get(`/transactions/${transactionId}`);
      return response.data;
    } catch (error) {
      console.error('Bank API get transaction error:', error.response?.data || error.message);
      throw error;
    }
  }

  async reconcileInvoices() {
    // Phase 1 stub: implemented in Phase 2 with real Fio matching logic.
    return [];
  }
}

module.exports = new BankService();