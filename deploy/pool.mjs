// Depositor pools on testnet. Amounts are in base units (MIST, 1e-6 tUSDC).
// <pool> is a name from ids.pools ("sui", "usdc").
//
// node pool.mjs create <name> <coinType> <epochMs> <lockMs> <minBet> <maxBet>   (admin becomes an operator)
// node pool.mjs deposit <pool> <amount> | withdraw <pool> <percent> | settle <pool> | claim <pool>
// node pool.mjs bet <pool> <coin_flip|dice|crash|atlas|prism|oracle|buy> <amount> [choice]
//      also pearl, honey, fjord, caravan, gelato, cats, tea; <game>_buy buys the bonus (100x, not caravan)
// node pool.mjs show <pool>
// Admin: public <pool> <0|1> <cap> | operator <pool> <address> <0|1> | maxbet <pool> <amount> | resume <pool>
//        fees <pool> <amount> | topup <pool> <amount>
// node pool.mjs migrate <amount>   moves SUI from the old House bank into the SUI pool as the operator's deposit
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { SUI_TYPE_ARG, normalizeStructTag } from '@mysten/sui/utils';
import { admin, client, ids, objects, run, saveIds } from './lib.mjs';

const [cmd, name, ...a] = process.argv.slice(2);
const L = ids.latest;
const pool = ids.pools?.[name];
const tx = new Transaction();
const T = pool && [pool.type];
const isSui = pool && normalizeStructTag(pool.type) === normalizeStructTag(SUI_TYPE_ARG);
const coin = (v) => coinWithBalance({ type: pool.type, balance: BigInt(v), useGasCoin: isSui });
const house = () => tx.object(ids.house);
const p = () => tx.object(pool.id);
const cap = () => tx.object(ids.adminCap);
const lp = (fn, args, types = T) => tx.moveCall({ target: `${L}::lp::${fn}`, typeArguments: types, arguments: args });
const position = async () => {
  const r = new Transaction(); r.setSender(admin.toSuiAddress());
  r.moveCall({ target: `${L}::pool::position`, typeArguments: T, arguments: [r.object(pool.id), r.pure.address(admin.toSuiAddress())] });
  const s = await client.simulateTransaction({ transaction: r, include: { commandResults: true } });
  const { bcs } = await import('@mysten/sui/bcs');
  const v = s.commandResults[0].returnValues.map((x) => x.bcs);
  return { shares: BigInt(bcs.u128().parse(v[0])), unlockMs: Number(bcs.u64().parse(v[1])), pendingDeposit: bcs.u64().parse(v[2]), pendingShares: bcs.u128().parse(v[3]), pendingEpoch: bcs.u64().parse(v[4]) };
};

const cmds = {
  async create() {
    const [type, epochMs, lockMs, minBet, maxBet] = a;
    lp('create_pool', [cap(), ...[epochMs, lockMs, minBet, maxBet].map((v) => tx.pure.u64(v))], [type]);
    const t = await run(tx);
    const id = objects(t).find(([, ty]) => ty.includes('::pool::Pool<'))[0];
    ids.pools = { ...ids.pools, [name]: { id, type } };
    saveIds();
    const next = new Transaction();
    next.moveCall({ target: `${L}::lp::set_operator`, typeArguments: [type], arguments: [next.object(ids.adminCap), next.object(id), next.pure.address(admin.toSuiAddress()), next.pure.bool(true)] });
    await run(next);
    console.log(name, id);
    return null;
  },
  async deposit() { lp('request_deposit', [house(), p(), coin(a[0])]); },
  async withdraw() { const { shares } = await position(); lp('request_withdraw', [house(), p(), tx.pure.u128(shares * BigInt(a[0]) / 100n)]); },
  async settle() { lp('settle', [house(), p()]); },
  async claim() { lp('claim', [house(), p()]); },
  async bet() {
    const [game, amount, choice = '1'] = a;
    const seven = /^(pearl|honey|fjord|caravan|gelato|cats|tea)(_buy)?$/.exec(game);
    const target = seven ? `${seven[1]}::${seven[2] ? 'buy_bonus' : 'spin'}` : { atlas: 'star_atlas::spin', prism: 'prism::spin', oracle: 'oracle::spin', buy: 'star_atlas::buy_bonus' }[game] ?? `casino::${game}`;
    tx.setGasBudget(game === 'oracle' || seven ? 300_000_000 : 50_000_000);
    const buy = game === 'buy' || !!seven?.[2];
    const extra = buy ? [tx.pure.u64(amount)] : game === 'crash' ? [tx.pure.u64(choice)] : game === 'dice' || game === 'coin_flip' ? [tx.pure.u8(Number(choice))] : [];
    tx.moveCall({ target: `${L}::${target}`, typeArguments: T, arguments: [house(), p(), tx.object.random(), coin(buy ? BigInt(amount) * 100n : amount), ...extra] });
  },
  async show() {
    const { object } = await client.core.getObject({ objectId: pool.id, include: { json: true } });
    console.log(object.json, await position());
    return null;
  },
  async public() { lp('set_public_deposits', [cap(), p(), tx.pure.bool(a[0] === '1'), tx.pure.u64(a[1] ?? 0)]); },
  async operator() { lp('set_operator', [cap(), p(), tx.pure.address(a[0]), tx.pure.bool(a[1] === '1')]); },
  async maxbet() { lp('set_max_bet', [cap(), p(), tx.pure.u64(a[0])]); },
  async resume() { lp('resume_bets', [cap(), p()]); },
  async fees() { tx.transferObjects([lp('take_protocol_fees', [cap(), p(), tx.pure.u64(a[0])])], admin.toSuiAddress()); },
  async topup() { lp('top_up_protocol', [p(), coin(a[0])]); },
  async migrate() {
    const c = tx.moveCall({ target: `${L}::casino::withdraw`, arguments: [cap(), house(), tx.pure.u64(name)] });
    tx.moveCall({ target: `${L}::lp::request_deposit`, typeArguments: [ids.pools.sui.type], arguments: [house(), tx.object(ids.pools.sui.id), c] });
  },
};
if (!cmds[cmd]) { console.error('unknown command, see the top of pool.mjs'); process.exit(1); }
if (await cmds[cmd]() !== null) {
  const t = await run(tx);
  const g = t.effects.gasUsed;
  console.log(cmd, t.digest, 'gas', { computation: +g.computationCost, storage: +g.storageCost, rebate: +g.storageRebate });
  for (const e of t.events) console.log(' ', e.eventType.split('::').slice(1).join('::').slice(0, 60), JSON.stringify(e.json));
}
