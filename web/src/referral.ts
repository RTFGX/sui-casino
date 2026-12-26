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

/** How a referrer is paid: 0 = share of net losses (RevShare), 1 = share of turnover. */
export type AffMode = 0 | 1;
export type ModeStats = { players: number; bets: number; wagered: number; wonByPlayers: number; claimable: number; claimed: number };
/** Shares as fractions (0.5 = 50%): of the house edge, of net losses, and the RevShare limit in house edges. */
export type AffTerms = { turnover: number; rev: number; revLimit: number };
export type AffStats = { mode: AffMode; terms: AffTerms; rev: ModeStats; turnover: ModeStats };

export async function readAffStats(client: SuiGrpcClient, addr: string): Promise<AffStats> {
  const [rev, turnover, terms, [mode]] = await view(client, addr, (tx) => {
    const house = tx.object(HOUSE), who = tx.pure.address(addr);
    tx.moveCall({ target: `${LATEST}::casino::affiliate_stats_by_mode`, arguments: [house, who, tx.pure.u8(0)] });
    tx.moveCall({ target: `${LATEST}::casino::affiliate_stats_by_mode`, arguments: [house, who, tx.pure.u8(1)] });
    tx.moveCall({ target: `${LATEST}::casino::affiliate_terms`, arguments: [house] });
    tx.moveCall({ target: `${LATEST}::casino::affiliate_mode`, arguments: [house, who] });
  });
  const nums = (r: Uint8Array[]) => r.map((b) => Number(bcs.u64().parse(b)));
  const stats = (r: Uint8Array[]): ModeStats => {
    const [players, bets, wagered, wonByPlayers, claimable, claimed] = nums(r);
    return { players, bets, wagered, wonByPlayers, claimable, claimed };
  };
  const [t, r, l] = nums(terms);
  return {
    mode: bcs.u8().parse(mode) as AffMode,
    terms: { turnover: t / 10000, rev: r / 10000, revLimit: l / 10000 },
    rev: stats(rev), turnover: stats(turnover),
  };
}

export function modeTx(mode: AffMode) {
  const tx = new Transaction();
  tx.moveCall({ target: `${LATEST}::casino::choose_affiliate_mode`, arguments: [tx.object(HOUSE), tx.pure.u8(mode)] });
  return tx;
}

export function claimTx() {
  const tx = new Transaction();
  tx.moveCall({ target: `${LATEST}::casino::claim_commission`, arguments: [tx.object(HOUSE)] });
  return tx;
}
