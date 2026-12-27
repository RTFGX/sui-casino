// Gas of the seven slots on testnet: simulates rounds on the live contract (nothing is sent),
// replays every one with the site code and prints the gas. node gas-seven.mjs [rounds per kind] [games]
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { admin, client, ids } from './lib.mjs';
import { GAME_NO, RoundBcs, replay } from '../web/src/slots/seven/games.ts';

const [N = '200', only] = process.argv.slice(2);
const pool = ids.pools.usdc, BET = 1_000_000n;
const kinds = Object.keys(GAME_NO).filter((g) => !only || only.split(',').includes(g)).flatMap((g) => (g === 'caravan' ? [[g, false]] : [[g, false], [g, true]]));
const sui = (v) => (v / 1e9).toFixed(4);
async function one(g, buy, k) {
  const tx = new Transaction();
  tx.setSender(admin.toSuiAddress());
  tx.setGasBudget(2_000_000_000 - k); // another budget = another digest = another random round
  tx.moveCall({ target: `${ids.latest}::${g}::${buy ? 'buy_bonus' : 'spin'}`, typeArguments: [pool.type], arguments: [tx.object(ids.house), tx.object(pool.id), tx.object.random(), coinWithBalance({ type: pool.type, balance: buy ? BET * 100n : BET }), ...(buy ? [tx.pure.u64(BET)] : [])] });
  for (let i = 0; ; i++) {
    try {
      const r = await client.simulateTransaction({ transaction: tx, include: { effects: true, events: true } });
      const t = r.Transaction || r.FailedTransaction;
      if (!t.status.success) return { err: t.status.error?.message };
      const p = RoundBcs.parse(t.events.find((e) => e.eventType.endsWith('::slot_kit::SlotRound')).bcs), u = t.effects.gasUsed;
      const w = replay(g, p.cells, buy);
      return { gas: +u.computationCost + +u.storageCost, net: +u.computationCost + +u.storageCost - +u.storageRebate, pay: Number(p.payout), free: Number(p.free), cells: p.cells.length, ok: w.used === p.cells.length && w.units === Number(p.units) && w.free === Number(p.free) };
    } catch (e) { if (i > 4) return { err: String(e).slice(0, 200) }; await new Promise((s) => setTimeout(s, 500 * (i + 1))); }
  }
}
await Promise.all(kinds.map(async ([g, buy]) => {
  const out = [];
  let k = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (k < +N) out.push(await one(g, buy, k++)); }));
  const good = out.filter((x) => !x.err), s = good.map((x) => x.gas).sort((a, b) => a - b), q = (p) => sui(s[Math.min(s.length - 1, Math.floor(p * s.length))]);
  const top = good.reduce((a, b) => (b.gas > a.gas ? b : a), { gas: 0 }), lost = good.filter((x) => !x.pay);
  console.log(`${g}${buy ? ' buy' : ''}`.padEnd(12), `n ${good.length}, replay wrong ${good.filter((x) => !x.ok).length}, errors ${out.length - good.length} ${out.find((x) => x.err)?.err ?? ''} | gas SUI p50 ${q(0.5)} p99 ${q(0.99)} max ${q(1)} (${top.cells} draws, ${top.free} free, pays ${top.pay / 1e6}) | dearest loss ${lost.length ? sui(Math.max(...lost.map((x) => x.gas))) : '-'} | RTP ${((100 * good.reduce((a, x) => a + x.pay, 0)) / good.length / 1e6 / (buy ? 100 : 1)).toFixed(0)}%`);
}));
