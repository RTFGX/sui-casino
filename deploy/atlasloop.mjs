import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import fs from 'fs';
import { makeStrips, grid, evalBase, evalExpand, SCATTER } from '../tools/slots/book.mjs';
const c = [7,6,5,5,4,3,3,2,2,1]; const st = makeStrips([c,c,c,c,c]);
const ids = JSON.parse(fs.readFileSync('ids.json'));
const ks = JSON.parse(fs.readFileSync(process.env.HOME + '/.sui/sui_config/sui.keystore'));
const kp = Ed25519Keypair.fromSecretKey(Buffer.from(ks[0], 'base64').subarray(1));
const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
const units = (stops, sp) => { const g = grid(st, stops); const b = evalBase(g); let u = b.win + SCATTER[Math.min(5,b.books)]*10; if (sp < 9) u += evalExpand(g, sp).win; return u; };
let bet = 0, won = 0;
for (let i = 0; i < +process.argv[2]; i++) {
  const tx = new Transaction(); tx.setGasBudget(200_000_000);
  tx.moveCall({ target: `${ids.latest}::star_atlas::spin`, arguments: [tx.object(ids.house), tx.object.random(), coinWithBalance({ balance: 10_000_000n })] });
  try {
    const r = await client.signAndExecuteTransaction({ transaction: tx, signer: kp, include: { effects: true, events: true } });
    const t = r.Transaction || r.FailedTransaction;
    const e = t.events[0].json; const s = [...Buffer.from(e.stops, 'base64')]; const f = [...Buffer.from(e.free_stops || '', 'base64')];
    let u = units(s, 255); for (let k = 0; k < f.length; k += 5) u += units(f.slice(k, k+5), e.special);
    bet += 0.01; won += +e.payout / 1e9;
    const ok = u === +e.units;
    if (!ok || f.length) console.log(i, t.digest, 'FS', f.length/5, 'special', e.special, 'units', e.units, 'js', u, ok ? 'OK' : 'MISMATCH', JSON.stringify(t.effects.gasUsed));
    if (i % 25 === 0) console.log(i, 'bet', bet.toFixed(2), 'won', won.toFixed(3));
  } catch (err) { console.log('err', err.message); }
}
console.log('done bet', bet, 'won', won);
