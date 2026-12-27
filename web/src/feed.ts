import { bcs } from '@mysten/sui/bcs';
import type { ClientWithCoreApi } from '@mysten/sui/client';
import { ATLAS_PKG, COINS, ORACLE_PKG, PACKAGE, POOL_PKG, PRISM_PKG, type Coin } from './config';
import { AtlasBcs } from './slots/atlasMath';
import { PrismBcs } from './slots/prismMath';
import { OracleBcs } from './slots/oracleMath';

export const BetBcs = bcs.struct('BetSettled', {
  game: bcs.u8(), player: bcs.Address, bet: bcs.u64(), choice: bcs.u64(), result: bcs.u64(), won: bcs.bool(), payout: bcs.u64(),
});
/** game: 0-2 classic games, 10+ slots (result = 1 when free spins were played). */
export type FeedItem = { id: string; cp: number; game: number; player: string; bet: number; choice: number; result: number; won: boolean; payout: number; digest: string; coin: Coin };

type SlotFeed = { game: number; type: string; parse: (b: Uint8Array) => { player: string; bet: number; payout: number; bonus: boolean } };
export const SLOT_FEEDS: SlotFeed[] = [
  { game: 10, type: `${ATLAS_PKG}::star_atlas::AtlasSpin`, parse: (b) => { const p = AtlasBcs.parse(b); return { player: p.player, bet: Number(p.bet), payout: Number(p.payout), bonus: p.special !== 255 }; } },
  { game: 11, type: `${PRISM_PKG}::prism::PrismSpin`, parse: (b) => { const p = PrismBcs.parse(b); return { player: p.player, bet: Number(p.bet), payout: Number(p.payout), bonus: p.respins.length > 0 }; } },
  { game: 12, type: `${ORACLE_PKG}::oracle::OracleSpin`, parse: (b) => { const p = OracleBcs.parse(b); return { player: p.player, bet: Number(p.bet), payout: Number(p.payout), bonus: Number(p.free) > 0 }; } },
];

let startCp: string | null = null;

export async function loadFeed(client: ClientWithCoreApi): Promise<FeedItem[]> {
  if (!startCp) {
    const cps = await client.core.listCheckpoints({ limit: 1, order: 'descending' });
    const latest = BigInt(cps.checkpoints[0].sequenceNumber);
    startCp = String(latest - 300_000n); // ~ last 2-3 days
  }
  const q = (type: string) => client.core.listEvents({ filter: { eventType: type }, limit: 40, order: 'descending', startCheckpoint: startCp! }).then((r) => r.events).catch(() => []);
  // The game events do not name the coin: bets that also closed a round in the USDC pool were made in it.
  const [usdc, classic, ...slots] = await Promise.all([q(`${POOL_PKG}::pool::RoundClosed<${COINS.usdc.type}>`), q(`${PACKAGE}::casino::BetSettled`), ...SLOT_FEEDS.map((f) => q(f.type))]);
  const inUsdc = new Set(usdc.map((e) => e.transactionDigest));
  const coinOf = (digest: string) => (inUsdc.has(digest) ? COINS.usdc : COINS.sui);
  const items: FeedItem[] = classic.map((e) => {
    const p = BetBcs.parse(e.bcs);
    return {
      id: `${e.transactionDigest}:${e.eventIndex}`, cp: Number(e.checkpoint), digest: e.transactionDigest, game: p.game, player: p.player,
      bet: Number(p.bet), choice: Number(p.choice), result: Number(p.result), won: p.won, payout: Number(p.payout), coin: coinOf(e.transactionDigest),
    };
  });
  slots.forEach((evs, k) => evs.forEach((e) => {
    const p = SLOT_FEEDS[k].parse(e.bcs);
    items.push({ id: `${e.transactionDigest}:${e.eventIndex}`, cp: Number(e.checkpoint), digest: e.transactionDigest, game: SLOT_FEEDS[k].game,
      player: p.player, bet: p.bet, choice: 0, result: p.bonus ? 1 : 0, won: p.payout > 0, payout: p.payout, coin: coinOf(e.transactionDigest) });
  }));
  return items.sort((a, b) => b.cp - a.cp).slice(0, 40);
}
