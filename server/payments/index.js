// One list of payment methods. The checkout page shows them in this order; switched-off ones are shown as "coming soon".
import { stripeProvider } from './stripe.js';
import { paypalProvider } from './paypal.js';
import { cryptoProvider } from './crypto.js';
import { bankCardProvider } from './bankcard.js';

export const PROVIDERS = [bankCardProvider, stripeProvider, paypalProvider, cryptoProvider];
export const getProvider = (id) => PROVIDERS.find((p) => p.id === id);
export const listMethods = () => PROVIDERS.map((p) => ({ id: p.id, label: p.label, enabled: p.enabled() }));
