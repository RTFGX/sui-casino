// Affiliate program: the referral link (?ref=<address>) and reads of the
// on-chain ledger (casino::affiliate, stored on the House object).
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import type { SuiGrpcClient } from '@mysten/sui/grpc';
import { HOUSE, LATEST } from './config';

const KEY = 'suicasino:ref';
const ADDR = /^0x[0-9a-fA-F]{64}$/;

/** Saves the referrer from ?ref= (first link wins, like the contract). */
export function captureRef() {
  const r = new URLSearchParams(location.search).get('ref');
  if (r && ADDR.test(r) && !localStorage.getItem(KEY)) localStorage.setItem(KEY, r.toLowerCase());
}
export const storedRef = () => localStorage.getItem(KEY);
export const refLink = (addr: string) => `${location.origin}${location.pathname}?ref=${addr}`;

/** Adds the one-time binding to a bet transaction (must come before the game call). */
export function addBind(tx: Transaction, referrer: string) {
  tx.moveCall({ target: `${LATEST}::casino::bind_referrer`, arguments: [tx.object(HOUSE), tx.pure.address(referrer)] });
}

/** Read-only call: runs the functions in a simulation and returns raw results. */
async function view(client: SuiGrpcClient, sender: string, build: (tx: Transaction) => void) {
  const tx = new Transaction();
  tx.setSender(sender);
  build(tx);
  const r = await client.core.simulateTransaction({ transaction: tx, include: { commandResults: true } });
  if (!r.commandResults) throw new Error('no results');
  return r.commandResults.map((c) => c.returnValues.map((v) => v.bcs));
}

export async function readReferrer(client: SuiGrpcClient, player: string): Promise<string | null> {
  const [[v]] = await view(client, player, (tx) =>
    tx.moveCall({ target: `${LATEST}::casino::referrer_of`, arguments: [tx.object(HOUSE), tx.pure.address(player)] }));
  return bcs.option(bcs.Address).parse(v) ?? null;
}

/** The pause flag of the current package (`House.paused` only stops versions before v8). */
export async function readPaused(client: SuiGrpcClient): Promise<boolean> {
  const [[v]] = await view(client, HOUSE, (tx) => tx.moveCall({ target: `${LATEST}::casino::is_paused`, arguments: [tx.object(HOUSE)] }));
  return bcs.bool().parse(v);
}

export type AffStats = { players: number; bets: number; wagered: number; wonByPlayers: number; claimable: number; claimed: number; shareBps: number };

export async function readAffStats(client: SuiGrpcClient, addr: string): Promise<AffStats> {
  const [s, [share]] = await view(client, addr, (tx) => {
    tx.moveCall({ target: `${LATEST}::casino::affiliate_stats`, arguments: [tx.object(HOUSE), tx.pure.address(addr)] });
    tx.moveCall({ target: `${LATEST}::casino::affiliate_share`, arguments: [tx.object(HOUSE)] });
  });
  const n = s.map((b) => Number(bcs.u64().parse(b)));
  return { players: n[0], bets: n[1], wagered: n[2], wonByPlayers: n[3], claimable: n[4], claimed: n[5], shareBps: Number(bcs.u64().parse(share)) };
}

export function claimTx() {
  const tx = new Transaction();
  tx.moveCall({ target: `${LATEST}::casino::claim_commission`, arguments: [tx.object(HOUSE)] });
  return tx;
}
