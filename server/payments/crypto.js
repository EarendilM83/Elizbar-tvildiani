// USDT on BNB Smart Chain (BEP20). The buyer sends USDT to Elizbar's address, then pastes the
// transaction hash. Elizbar checks it on bscscan.com and marks the order paid in the admin page.
// The address shown AND the QR code both come from config.crypto.usdtBep20Address (USDT_BEP20_ADDRESS).
import QRCode from 'qrcode';
import { config } from '../config.js';

export const isRealAddress = (a) => /^0x[0-9a-fA-F]{40}$/.test(a);
export const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/;

export const cryptoProvider = {
  id: 'usdt_bep20',
  label: 'USDT (BEP20)',
  enabled: () => !!config.crypto.usdtBep20Address,
  async start(order) {
    const address = config.crypto.usdtBep20Address;
    return {
      crypto: {
        network: 'BNB Smart Chain (BEP20)',
        token: 'USDT',
        amount: (order.amount_cents / 100).toFixed(2),
        address,
        qr: await QRCode.toDataURL(address, { margin: 1, width: 240 }),
        demo: !isRealAddress(address), // true while the placeholder address is in use: do not send money
      },
    };
  },
};
