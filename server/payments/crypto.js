import QRCode from 'qrcode';
import { config } from '../config.js';

const validAddress = (a) => /^0x[0-9a-fA-F]{40}$/.test(a) && !/^0x0+$/.test(a);
export const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/;

// Submitting a hash only queues a manual transfer review. Access requires
// confirmation by a verified admin after checking the transaction on BSC.
export const cryptoProvider = {
  id: 'usdt_bep20',
  label: 'USDT (BEP20)',
  enabled: () => validAddress(config.crypto.usdtBep20Address),
  async start(order) {
    const address = order.walletAddress;
    if (!validAddress(address) || order.currency !== 'USD') throw new Error('Invalid USDT configuration');
    return {
      crypto: {
        address,
        amount: (order.amount_cents / 100).toFixed(2),
        qrDataUrl: await QRCode.toDataURL(address, { margin: 4, width: 256 }),
      },
    };
  },
};
