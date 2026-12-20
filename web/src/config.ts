import { createDAppKit } from '@mysten/dapp-kit-core';
import { browserWalletInitializer } from './browserWallet';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { registerSuiSnapWallet } from '@kunalabs-io/sui-snap-wallet';

// MetaMask: Sui works through the "Sui" Snap by Kuna Labs (npm:@kunalabs-io/sui-metamask-snap).
// Always listed, so people see the option; without MetaMask the connect fails with a hint.
registerSuiSnapWallet();

export const PACKAGE = '0x3bc2d2f9be4ad2be8cb72e5c31a127d452bbb4756ba95995c10a7361f3ea4820';
/** Latest upgraded package: new modules (slots) live here; their event types use this id. */
export const LATEST = '0x1eebbffb8a2d95a769d7410ed4d8e9828d85894bcac554c8cf6a6517d955f42c';
/** Package version in which each slot module (and its event type) first appeared. */
export const ATLAS_PKG = '0x621fb1fe4078bbd3d9d484dc2a2ca92c397497b8aefd37c99e2eaee7d858344b';
export const ORACLE_PKG = '0x2ca9ae3fede6e20f9fcee445c918840a720654729f9591c737dc3e56aa2fbc67';
export const PRISM_PKG = '0x5bff480e0381e59235f3512ef71ff06441e59e03113ade7ea8700710b2d7495d';
export const HOUSE = '0xcb79f556c5cdc94a229204a30d6055f8463282295a620434464f8bf1e4ea4a72';
export const EXPLORER = 'https://suiscan.xyz/testnet';
export const MIST = 1_000_000_000;
export const MIN_BET = 0.01;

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
