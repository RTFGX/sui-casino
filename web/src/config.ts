import { createDAppKit } from '@mysten/dapp-kit-core';
import { browserWalletInitializer } from './browserWallet';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { registerSuiSnapWallet, subscribeMetaMaskProvider } from '@kunalabs-io/sui-snap-wallet';

// MetaMask: Sui works through the "Sui" Snap by Kuna Labs (npm:@kunalabs-io/sui-metamask-snap).
// The option appears in the wallet list only when MetaMask is installed.
let snapRegistered = false;
subscribeMetaMaskProvider((info) => {
  if (info.available && !snapRegistered) {
    snapRegistered = true;
    registerSuiSnapWallet();
  }
});

export const PACKAGE = '0x3bc2d2f9be4ad2be8cb72e5c31a127d452bbb4756ba95995c10a7361f3ea4820';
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
