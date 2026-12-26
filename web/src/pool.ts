// Depositor pools (casino::pool): reads of the shared Pool objects and the
// transactions of depositors.
import { Transaction, coinWithBalance, type TransactionArgument } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { deriveDynamicFieldID } from '@mysten/sui/utils';
import type { SuiGrpcClient } from '@mysten/sui/grpc';
import { HOUSE, LATEST, type Coin } from './config';
import { view } from './referral';

// Rules of the contract (constants in pool.move).
export const PROTOCOL_SHARE = 0.3;
const BET_DIVISOR = 10_000, PAYOUT_DIVISOR = 10, TIGHTEN_AT = 0.97, MAX_HOLDER = 0.2, MIN_DEPOSIT_BETS = 100;
/** Shares per base unit in a new pool, so the price of a share starts at 1. */
const INITIAL_SHARES = 1e6;

/** Amounts are in base units, `price` is the value of a share after the protocol's part of the open profit (1 = start). */
export type PoolState = {
  bank: number; protocol: number; owed: number; incoming: number; fees: number;
  shares: number; price: number; mark: number;
  /** 0.05 = the bank is 5% below its peak. */
  drawdown: number; halted: boolean; tight: boolean;
  maxBet: number; maxPayout: number;
  bets: number; wagered: number;
  epoch: number; nextSettleMs: number; epochMs: number; lockMs: number;
  publicDeposits: boolean; depositCap: number; minDeposit: number; operators: string[];
  epochsTable: string; positionsTable: string; positionsCount: number;
};

type Json = Record<string, unknown>;

export async function readPool(client: SuiGrpcClient, coin: Coin): Promise<PoolState> {
  const { object } = await client.core.getObject({ objectId: coin.pool, include: { json: true } });
  const j = object.json as Json;
  const n = (k: string) => Number(j[k]);
  const table = (k: string) => j[k] as { id: string; size: string };
  const bank = n('bank'), shares = n('shares'), peak = Math.max(n('peak_before'), n('peak_now'), bank);
  const drawdown = peak ? 1 - bank / peak : 0;
  const tight = bank <= peak * TIGHTEN_AT;
  const base = tight ? Math.floor(bank / 2) : bank;
  const gross = shares ? (bank / shares) * INITIAL_SHARES : 1, mark = n('hwm') / 1e18 * INITIAL_SHARES;
  return {
    bank, shares, protocol: n('protocol'), owed: n('affiliates_owed'), incoming: n('incoming'), fees: n('fees'),
    price: gross > mark ? gross - (gross - mark) * PROTOCOL_SHARE : gross, mark,
    drawdown, tight, halted: j.halted === true,
    maxBet: Math.min(Math.floor(base / BET_DIVISOR), n('max_bet')), maxPayout: Math.floor(base / PAYOUT_DIVISOR),
    bets: n('bets'), wagered: n('wagered'),
    epoch: n('epoch'), nextSettleMs: n('next_settle_ms'), epochMs: n('epoch_ms'), lockMs: n('lock_ms'),
    publicDeposits: j.public_deposits === true, depositCap: n('deposit_cap'), minDeposit: n('min_bet') * MIN_DEPOSIT_BETS,
    operators: (j.operators as { contents: string[] }).contents,
    epochsTable: table('epochs').id, positionsTable: table('positions').id, positionsCount: Number(table('positions').size),
  };
}

/** One daily settlement. */
export type Epoch = { index: number; timeMs: number; price: number; fee: number; deposited: number; withdrawn: number };

/** The last `count` settlements, newest first. */
export async function readEpochs(client: SuiGrpcClient, p: PoolState, count = 31): Promise<Epoch[]> {
  const index = Array.from({ length: Math.min(count, p.epoch) }, (_, i) => p.epoch - 1 - i);
  if (!index.length) return [];
  const objectIds = index.map((i) => deriveDynamicFieldID(p.epochsTable, 'u64', bcs.u64().serialize(i).toBytes()));
  const { objects } = await client.core.getObjects({ objectIds, include: { json: true } });
  return objects.flatMap((o, i) => {
    if (o instanceof Error) return [];
    const v = (o.json as { value: Json }).value;
    const shares = Number(v.shares);
    return [{
      index: index[i], timeMs: Number(v.time_ms), price: shares ? (Number(v.equity) / shares) * INITIAL_SHARES : 1,
      fee: Number(v.fee), deposited: Number(v.deposited), withdrawn: Number(v.withdrawn),
    }];
  });
}

/** Change of the share price over `days` (0.05 = +5%), or null if the pool is younger. */
export function priceChange(p: PoolState, epochs: Epoch[], days: number): number | null {
  const then = epochs.find((e) => e.timeMs <= Date.now() - days * 86_400_000);
  return then ? p.price / then.price - 1 : null;
}

export type Holder = { owner: string; share: number; operator: boolean };

/** Largest depositors among the first 200 (enough while the pool is closed to the public). */
export async function readHolders(client: SuiGrpcClient, p: PoolState): Promise<Holder[]> {
  const { dynamicFields } = await client.core.listDynamicFields({ parentId: p.positionsTable, limit: 200 });
  const ids = dynamicFields.map((f) => f.fieldId);
  if (!ids.length || !p.shares) return [];
  const { objects } = await client.core.getObjects({ objectIds: ids, include: { json: true } });
  return objects.flatMap((o) => {
    if (o instanceof Error) return [];
    const { name, value } = o.json as { name: string; value: Json };
    const waiting = Number(value.pending_epoch) === p.epoch ? Number(value.pending_shares) : 0;
    return [{ owner: name, share: (Number(value.shares) + waiting) / p.shares, operator: p.operators.includes(name) }];
  }).filter((h) => h.share > 0).sort((a, b) => b.share - a.share);
}

export type MyPosition = {
  shares: bigint; unlockMs: number; value: number; deposited: number; withdrawn: number;
  pendingDeposit: number; pendingShares: bigint;
  /** The request was executed at a settlement and can be collected. */
  executed: boolean;
};

export async function readPosition(client: SuiGrpcClient, coin: Coin, p: PoolState, owner: string): Promise<MyPosition> {
  const [r, [value]] = await view(client, owner, (tx) => {
    for (const fn of ['position', 'value_of']) {
      tx.moveCall({ target: `${LATEST}::pool::${fn}`, typeArguments: [coin.type], arguments: [tx.object(coin.pool), tx.pure.address(owner)] });
    }
  });
  const u64 = (b: Uint8Array) => Number(bcs.u64().parse(b)), u128 = (b: Uint8Array) => BigInt(bcs.u128().parse(b));
  const pendingDeposit = u64(r[2]), pendingShares = u128(r[3]);
  return {
    shares: u128(r[0]), unlockMs: u64(r[1]), pendingDeposit, pendingShares, value: u64(value), deposited: u64(r[5]), withdrawn: u64(r[6]),
    executed: (pendingDeposit > 0 || pendingShares > 0n) && u64(r[4]) < p.epoch,
  };
}

/** Why this address cannot deposit, or null if it can. */
export function depositBlock(p: PoolState, owner: string, held: number, amount: number): 'closed' | 'cap' | 'share' | null {
  if (p.operators.includes(owner)) return null;
  if (!p.publicDeposits) return 'closed';
  const total = p.bank + p.incoming + amount;
  if (total > p.depositCap) return 'cap';
  return held + amount > total * MAX_HOLDER ? 'share' : null;
}

type Arg = (tx: Transaction) => TransactionArgument;
/** A transaction with one call `lp::fn(house, pool, ...args)`. */
function call(coin: Coin, fn: string, ...args: Arg[]) {
  const tx = new Transaction();
  tx.moveCall({ target: `${LATEST}::lp::${fn}`, typeArguments: [coin.type], arguments: [tx.object(HOUSE), tx.object(coin.pool), ...args.map((f) => f(tx))] });
  return tx;
}
export const depositTx = (coin: Coin, amount: bigint) => call(coin, 'request_deposit', (tx) => tx.add(coinWithBalance({ type: coin.type, balance: amount })));
export const withdrawTx = (coin: Coin, shares: bigint) => call(coin, 'request_withdraw', (tx) => tx.pure.u128(shares));
export const claimTx = (coin: Coin) => call(coin, 'claim');
export const settleTx = (coin: Coin) => call(coin, 'settle');
