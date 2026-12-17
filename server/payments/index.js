import { stripeProvider } from './stripe.js';
import { paypalProvider } from './paypal.js';
import { cryptoProvider } from './crypto.js';

const providers = [stripeProvider, paypalProvider, cryptoProvider];
export const getProvider = (id) => providers.find((p) => p.id === id);
export const listMethods = () => providers.map((p) => ({ id: p.id, label: p.label, enabled: p.enabled() }));
