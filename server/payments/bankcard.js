// SLOT for a Georgian bank card gateway: Bank of Georgia (iPay / BOG Payments API) or TBC (TBC Checkout).
// Not built yet: it stays switched off until Elizbar has a merchant agreement and API keys.
// When keys arrive, implement start() (create the bank's payment and return its redirect URL)
// and check() (ask the bank whether the payment succeeded), following the bank's API docs:
//   BOG: https://api.bog.ge/docs/en/payments/introduction  (the older iPay API is deprecated)
//   TBC: https://developers.tbcbank.ge/page/e-commerce
import { config } from '../config.js';

export const bankCardProvider = {
  id: 'bank_card',
  label: 'Bank card (Visa, Mastercard)',
  enabled: () => false, // flip to a real check once start() and check() are written
  configured: () => !!(config.bankCard.provider && config.bankCard.clientId && config.bankCard.clientSecret),
  async start() {
    throw Object.assign(new Error('Bank card payments are not set up yet'), { status: 503 });
  },
};
