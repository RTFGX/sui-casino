// "Browser wallet": like dApp Kit's burner wallet, but the key is kept in
// localStorage so the address and test SUI survive a page reload.
// Testnet only: anyone with access to this browser profile can read the key.
import {
  ReadonlyWalletAccount, StandardConnect, StandardEvents, SuiSignAndExecuteTransaction,
  SuiSignPersonalMessage, SuiSignTransaction, getWallets,
  type SuiSignAndExecuteTransactionInput, type SuiSignPersonalMessageInput, type SuiSignTransactionInput, type Wallet,
} from '@mysten/wallet-standard';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { toBase64 } from '@mysten/sui/utils';
import type { ClientWithCoreApi } from '@mysten/sui/client';

const KEY = 'suicasino:browser-wallet-key';
const ICON = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#1A56DB"/><rect x="7" y="10" width="18" height="13" rx="2" fill="none" stroke="#fff" stroke-width="2"/><circle cx="20" cy="16.5" r="1.6" fill="#fff"/></svg>')}` as const;

function loadKeypair() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return Ed25519Keypair.fromSecretKey(saved);
  } catch { /* fall through */ }
  const kp = new Ed25519Keypair();
  try { localStorage.setItem(KEY, kp.getSecretKey()); } catch { /* private mode */ }
  return kp;
}

class BrowserWallet implements Wallet {
  #kp = loadKeypair();
  #client: ClientWithCoreApi;
  #account: ReadonlyWalletAccount;
  constructor(client: ClientWithCoreApi) {
    this.#client = client;
    this.#account = new ReadonlyWalletAccount({
      address: this.#kp.getPublicKey().toSuiAddress(),
      publicKey: this.#kp.getPublicKey().toSuiBytes(),
      chains: this.chains,
      features: [SuiSignTransaction, SuiSignAndExecuteTransaction, SuiSignPersonalMessage],
    });
  }
  get version() { return '1.0.0' as const; }
  get name() { return 'Кошелёк в браузере (тест)'; }
  get icon() { return ICON; }
  get chains() { return ['sui:testnet'] as const; }
  get accounts() { return [this.#account]; }
  get features() {
    return {
      [StandardConnect]: { version: '1.0.0', connect: async () => ({ accounts: this.accounts }) },
      [StandardEvents]: { version: '1.0.0', on: () => () => {} },
      [SuiSignPersonalMessage]: {
        version: '1.1.0',
        signPersonalMessage: (i: SuiSignPersonalMessageInput) => this.#kp.signPersonalMessage(i.message),
      },
      [SuiSignTransaction]: {
        version: '2.0.0',
        signTransaction: async ({ transaction }: SuiSignTransactionInput) => {
          const bytes = await Transaction.from(await transaction.toJSON()).build({ client: this.#client });
          return this.#kp.signTransaction(bytes);
        },
      },
      [SuiSignAndExecuteTransaction]: {
        version: '2.0.0',
        signAndExecuteTransaction: async ({ transaction }: SuiSignAndExecuteTransactionInput) => {
          const tx = Transaction.from(await transaction.toJSON());
          const bytes = await tx.build({ client: this.#client });
          const r = await this.#kp.signAndExecuteTransaction({ transaction: tx, client: this.#client });
          const t = r.Transaction ?? r.FailedTransaction;
          return { bytes: toBase64(bytes), signature: t.signatures[0], digest: t.digest, effects: toBase64(t.effects.bcs!) };
        },
      },
    };
  }
}

export function browserWalletInitializer() {
  return {
    id: 'suicasino-browser-wallet',
    initialize({ getClient }: { networks: readonly string[]; getClient: (n: string) => ClientWithCoreApi }) {
      return { unregister: getWallets().register(new BrowserWallet(getClient('testnet'))) };
    },
  };
}
