const axios = require('axios');

class FakturoidService {
  constructor() {
    this.baseURL = process.env.FAKTUROID_API_URL || 'https://app.fakturoid.cz/api/v3';
    this.accountSlug = process.env.FAKTUROID_ACCOUNT_SLUG || '';
    this.clientId = process.env.FAKTUROID_CLIENT_ID || '';
    this.clientSecret = process.env.FAKTUROID_CLIENT_SECRET || '';
    this.redirectUri = process.env.FAKTUROID_REDIRECT_URI || '';
    this.accessToken = process.env.FAKTUROID_ACCESS_TOKEN || '';
    this.refreshToken = process.env.FAKTUROID_REFRESH_TOKEN || '';
    this.flow = process.env.FAKTUROID_OAUTH_FLOW || 'client_credentials';
    this.userAgent = process.env.FAKTUROID_USER_AGENT || 'Snackbar Warehouse (admin@localhost)';

    this.tokenCache = {
      accessToken: this.accessToken,
      refreshToken: this.refreshToken,
      tokenType: 'Bearer',
      expiresAt: this.accessToken ? Date.now() + (60 * 60 * 1000) : 0
    };

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': this.userAgent
    };

    const axiosConfig = {
      baseURL: this.baseURL,
      headers
    };

    this.authMode = this.accessToken ? 'access_token' : (this.clientId && this.clientSecret ? this.flow : 'none');

    this.client = axios.create(axiosConfig);
  }

  isConfigured() {
    return this.authMode !== 'none' && Boolean(this.clientId || this.accessToken);
  }

  getAuthMode() {
    return this.authMode;
  }

  getAccountBaseUrl(accountSlug = this.accountSlug) {
    if (!accountSlug) {
      throw new Error('Fakturoid account slug is missing. Set FAKTUROID_ACCOUNT_SLUG or let /user.json resolve it.');
    }

    return `${this.baseURL}/accounts/${accountSlug}`;
  }

  async requestToken(formPayload) {
    const headers = {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': this.userAgent
    };

    const authConfig = {
      baseURL: this.baseURL,
      headers
    };

    if (this.clientId && this.clientSecret) {
      authConfig.auth = {
        username: this.clientId,
        password: this.clientSecret
      };
    }

    const response = await axios.post('/oauth/token', new URLSearchParams(formPayload).toString(), authConfig);
    const data = response.data || {};
    const expiresIn = Number(data.expires_in || 7200);
    this.tokenCache = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || this.tokenCache.refreshToken,
      tokenType: data.token_type || 'Bearer',
      expiresAt: Date.now() + (Math.max(60, expiresIn - 60) * 1000)
    };

    return this.tokenCache;
  }

  async exchangeClientCredentialsToken() {
    if (!this.clientId || !this.clientSecret) {
      throw new Error('FAKTUROID_CLIENT_ID and FAKTUROID_CLIENT_SECRET are required for client credentials flow.');
    }

    return this.requestToken({ grant_type: 'client_credentials' });
  }

  async exchangeAuthorizationCode(code) {
    if (!this.clientId || !this.clientSecret || !this.redirectUri) {
      throw new Error('FAKTUROID_CLIENT_ID, FAKTUROID_CLIENT_SECRET and FAKTUROID_REDIRECT_URI are required for authorization code flow.');
    }

    return this.requestToken({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.redirectUri
    });
  }

  async refreshAccessToken() {
    if (!this.tokenCache.refreshToken) {
      throw new Error('No refresh token available.');
    }

    return this.requestToken({
      grant_type: 'refresh_token',
      refresh_token: this.tokenCache.refreshToken
    });
  }

  async ensureAccessToken() {
    if (this.tokenCache.accessToken && Date.now() < this.tokenCache.expiresAt) {
      return this.tokenCache;
    }

    if (this.flow === 'authorization_code' && this.tokenCache.refreshToken) {
      return this.refreshAccessToken();
    }

    return this.exchangeClientCredentialsToken();
  }

  async requestWithAuth(method, path, options = {}) {
    const token = await this.ensureAccessToken();
    const headers = {
      ...(options.headers || {}),
      Authorization: `${token.tokenType || 'Bearer'} ${token.accessToken}`,
      Accept: 'application/json',
      'User-Agent': this.userAgent
    };

    return this.client.request({
      method,
      url: path,
      data: options.data,
      params: options.params,
      headers
    });
  }

  async getCurrentUser() {
    const response = await this.requestWithAuth('GET', '/user.json');
    return response.data;
  }

  async resolveAccountSlug() {
    if (this.accountSlug) {
      return this.accountSlug;
    }

    const currentUser = await this.getCurrentUser();
    const defaultAccount = currentUser?.default_account;

    if (defaultAccount) {
      this.accountSlug = defaultAccount;
      return this.accountSlug;
    }

    const firstAccount = Array.isArray(currentUser?.accounts) ? currentUser.accounts[0]?.slug : null;
    if (firstAccount) {
      this.accountSlug = firstAccount;
      return this.accountSlug;
    }

    throw new Error('Unable to resolve Fakturoid account slug from /user.json.');
  }

  async ensureAccountBaseUrl() {
    const slug = await this.resolveAccountSlug();
    return this.getAccountBaseUrl(slug);
  }

  async getAccountClient() {
    const baseURL = await this.ensureAccountBaseUrl();
    const token = await this.ensureAccessToken();

    return axios.create({
      baseURL,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': this.userAgent,
        Authorization: `${token.tokenType || 'Bearer'} ${token.accessToken}`
      }
    });
  }

  async validateConnection() {
    if (!this.isConfigured()) {
      throw new Error('Fakturoid integration is not configured. Set FAKTUROID_CLIENT_ID / FAKTUROID_CLIENT_SECRET (or FAKTUROID_ACCESS_TOKEN).');
    }

    const currentUser = await this.getCurrentUser();
    const accountSlug = await this.resolveAccountSlug();
    const accountClient = await this.getAccountClient();
    const response = await accountClient.get('/invoices.json', { params: { page: 1 } });

    return {
      ok: true,
      authMode: this.getAuthMode(),
      accountSlug,
      currentUser: {
        id: currentUser.id,
        fullName: currentUser.full_name,
        email: currentUser.email,
        defaultAccount: currentUser.default_account,
        accounts: Array.isArray(currentUser.accounts) ? currentUser.accounts.map(account => ({
          slug: account.slug,
          name: account.name,
          permission: account.permission,
          allowedScope: account.allowed_scope
        })) : []
      },
      sampleCount: Array.isArray(response.data) ? response.data.length : 0
    };
  }

  async createInvoice(invoiceData) {
    try {
      const accountClient = await this.getAccountClient();
      const preferredSubjectName = process.env.FAKTUROID_DEFAULT_SUBJECT_NAME || 'Snackbar zákazník';
      const subject = await this.findOrCreateSubject({
        name: preferredSubjectName,
        exactName: true
      });

      const invoicePayload = {
        subject_id: subject.id,
        custom_id: String(invoiceData.basketId || invoiceData.basket_id || ''),
        variable_symbol: invoiceData.variable_symbol || undefined,
        private_note: invoiceData.private_note || undefined,
        document_type: 'invoice',
        status: 'open',
        payment_method: 'bank',
        vat_price_mode: 'without_vat',
        lines: (invoiceData.items || []).map((item) => ({
          name: item.name,
          quantity: Number(item.quantity) || 1,
          unit_name: item.unit_name || 'ks',
          unit_price: Number(item.price),
          vat_rate: item.vat_rate ?? 0
        }))
      };

      const response = await accountClient.post('/invoices.json', invoicePayload);
      return response.data;
    } catch (error) {
      console.error('Fakturoid create invoice error:', error.response?.data || error.message);
      throw error;
    }
  }

  async markAsPaid(invoiceId) {
    try {
      const accountClient = await this.getAccountClient();
      const response = await accountClient.post(`/invoices/${invoiceId}/fire.json`, {
        event: 'mark_as_paid'
      });
      return response.data;
    } catch (error) {
      console.error('Fakturoid mark as paid error:', error.response?.data || error.message);
      throw error;
    }
  }

  async getInvoice(invoiceId) {
    try {
      const accountClient = await this.getAccountClient();
      const response = await accountClient.get(`/invoices/${invoiceId}.json`);
      return response.data;
    } catch (error) {
      console.error('Fakturoid get invoice error:', error.response?.data || error.message);
      throw error;
    }
  }

  async findSubjectByQuery(query, { exact = false } = {}) {
    const accountClient = await this.getAccountClient();
    const normalizedQuery = String(query || '').trim().toLowerCase();
    const subjects = [];

    for (let page = 1; page <= 25; page += 1) {
      const response = await accountClient.get('/subjects.json', {
        params: { page }
      });

      const pageSubjects = Array.isArray(response.data) ? response.data : [];
      subjects.push(...pageSubjects);

      if (pageSubjects.length < 40) {
        break;
      }
    }

    return subjects.find((subject) => {
      const haystacks = [subject.name, subject.full_name, subject.email, subject.custom_id]
        .filter(Boolean)
        .map((value) => String(value).toLowerCase());

      return exact
        ? haystacks.some((value) => value === normalizedQuery)
        : haystacks.some((value) => value.includes(normalizedQuery));
    }) || null;
  }

  async findOrCreateSubject({ name, email, customId, exactName = false }) {
    const accountClient = await this.getAccountClient();

    if (name) {
      const exactNameMatch = await this.findSubjectByQuery(name, { exact: true });
      if (exactNameMatch) {
        return exactNameMatch;
      }
    }

    if (customId) {
      const exactMatch = await this.findSubjectByQuery(customId);
      if (exactMatch) {
        return exactMatch;
      }
    }

    if (email) {
      const emailMatch = await this.findSubjectByQuery(email);
      if (emailMatch) {
        return emailMatch;
      }
    }

    if (name) {
      const nameMatch = await this.findSubjectByQuery(name);
      if (nameMatch) {
        return nameMatch;
      }
    }

    const createPayload = {
      name,
      email: email || undefined,
      custom_id: customId || undefined,
      type: 'customer'
    };

    const createResponse = await accountClient.post('/subjects.json', createPayload);
    return createResponse.data;
  }
}

module.exports = new FakturoidService();