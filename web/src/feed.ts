import { bcs } from '@mysten/sui/bcs';
import type { ClientWithCoreApi } from '@mysten/sui/client';
import { PACKAGE } from './config';

export const BetBcs = bcs.struct('BetSettled', {
  game: bcs.u8(), player: bcs.Address, bet: bcs.u64(), choice: bcs.u64(), result: bcs.u64(), won: bcs.bool(), payout: bcs.u64(),
});
export type FeedItem = { id: string; game: number; player: string; bet: number; choice: number; result: number; won: boolean; payout: number; digest: string };

let startCp: string | null = null;

export async function loadFeed(client: ClientWithCoreApi): Promise<FeedItem[]> {
  if (!startCp) {
    const cps = await client.core.listCheckpoints({ limit: 1, order: 'descending' });
    const latest = BigInt(cps.checkpoints[0].sequenceNumber);
    startCp = String(latest - 300_000n); // ~ last 2-3 days
  }
  const r = await client.core.listEvents({ filter: { eventType: `${PACKAGE}::casino::BetSettled` }, limit: 30, order: 'descending', startCheckpoint: startCp });
  return r.events.map((e) => {
    const p = BetBcs.parse(e.bcs);
    return {
      id: `${e.transactionDigest}:${e.eventIndex}`, digest: e.transactionDigest, game: p.game, player: p.player,
      bet: Number(p.bet), choice: Number(p.choice), result: Number(p.result), won: p.won, payout: Number(p.payout),
    };
  });
}
