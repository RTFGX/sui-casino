import { createDAppKit } from '@mysten/dapp-kit-core';
import { browserWalletInitializer } from './browserWallet';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { registerSuiSnapWallet } from '@kunalabs-io/sui-snap-wallet';

// MetaMask: Sui works through the "Sui" Snap by Kuna Labs (npm:@kunalabs-io/sui-metamask-snap).
// Always listed, so people see the option; without MetaMask the connect fails with a hint.
registerSuiSnapWallet();

export const PACKAGE = '0x3bc2d2f9be4ad2be8cb72e5c31a127d452bbb4756ba95995c10a7361f3ea4820';
/** Latest upgraded package: new modules (slots) live here; their event types use this id. */
export const LATEST = '0xd9d1a25c5f0246799b944c4d618eb6585f490d7e01941b1129bd3642d22d2459';
/** Package version in which each slot module (and its event type) first appeared. */
export const ATLAS_PKG = '0x621fb1fe4078bbd3d9d484dc2a2ca92c397497b8aefd37c99e2eaee7d858344b';
export const ORACLE_PKG = '0x2ca9ae3fede6e20f9fcee445c918840a720654729f9591c737dc3e56aa2fbc67';
export const PRISM_PKG = '0x5bff480e0381e59235f3512ef71ff06441e59e03113ade7ea8700710b2d7495d';
/** slot_kit: the shared event of the seven slots (web/src/slots/seven). */
export const SLOT_KIT_PKG = '0xd9d1a25c5f0246799b944c4d618eb6585f490d7e01941b1129bd3642d22d2459';
export const HOUSE = '0xcb79f556c5cdc94a229204a30d6055f8463282295a620434464f8bf1e4ea4a72';
export const EXPLORER = 'https://suiscan.xyz/testnet';
export const MIST = 1_000_000_000;
/** Package version in which `casino::pool` first appeared (its event types use this id). */
export const POOL_PKG = '0x9eec5cfc0cbb746c09a44868af65fc74b83b3c51935fdf0a5d51c7b1e78641dc';

/** A coin players can bet in. Each has its own depositor pool. */
export type Coin = {
  id: 'sui' | 'usdc';
  sym: string;
  type: string;
  /** Base units in one coin. */
  scale: number;
  pool: string;
  /** Smallest bet, as in the pool. */
  min: number;
  /** Bet steps of the slots and the bet offered first. */
  steps: number[];
  start: number;
};
export const COINS: Record<Coin['id'], Coin> = {
  sui: {
    id: 'sui', sym: 'SUI', type: '0x2::sui::SUI', scale: 1e9, min: 0.001, start: 0.005, steps: [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.5, 1],
    pool: '0x89dae6a8fcd24ae07f06fabca327763f2145ecb3c0bf0a3570d1484d16363d58',
  },
  usdc: {
    id: 'usdc', sym: 'tUSDC', scale: 1e6, min: 0.01, start: 1, steps: [0.1, 0.2, 0.5, 1, 2, 5, 10],
    type: '0x213894353e30b40affcb2ae6ff13b1ed27f98f966830900f9711fa31b7c7fb44::tusdc::TUSDC',
    pool: '0xb77e35a8f2d15d78332a7dae5772fa86e7cd4bb180265f31815b7003cb36f613',
  },
};
/** Anyone can mint this play money (testcoin/). */
export const USDC_FAUCET = '0xd5ecf00ec4a699b41f505d8b4204c9b1e1d27c3bfe345f8ef1b15cac212f423c';

export const dAppKit = createDAppKit({
  networks: ['testnet'],
  createClient: (network) => new SuiGrpcClient({ network, baseUrl: 'https://fullnode.testnet.sui.io:443' }),
  walletInitializers: [browserWalletInitializer()],
  slushWalletConfig: { appName: 'Sui Casino (testnet)' },
  storageKey: 'suicasino:wallet',
});

declare module '@mysten/dapp-kit-react' {
  interface Register {
    dAppKit: typeof dAppKit;
  }
}
