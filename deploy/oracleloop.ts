// Plays N real Prism rounds on testnet and re-evaluates each in the site's math.
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import fs from 'fs';
import { OracleBcs, playOracle } from '../web/src/slots/oracleMath.ts';
const ids = JSON.parse(fs.readFileSync(new URL('./ids.json', import.meta.url), 'utf8'));
const ks = JSON.parse(fs.readFileSync(process.env.HOME + '/.sui/sui_config/sui.keystore', 'utf8'));
const kp = Ed25519Keypair.fromSecretKey(Buffer.from(ks[0], 'base64').subarray(1));
const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
let bet = 0, won = 0;
for (let i = 0; i < +process.argv[2]; i++) {
  const tx = new Transaction(); tx.setGasBudget(200_000_000);
  tx.moveCall({ target: `${ids.latest}::oracle::spin`, arguments: [tx.object(ids.house), tx.object.random(), coinWithBalance({ balance: 10_000_000n })] });
  try {
    const r = await client.signAndExecuteTransaction({ transaction: tx, signer: kp, include: { effects: true, events: true } });
    const t = (r as any).Transaction || (r as any).FailedTransaction;
    const p = OracleBcs.parse(t.events[0].bcs);
    const rp = playOracle(p.cells.map(Number), Number(p.free));
    const u = rp.units;
    bet += 0.01; won += Number(p.payout) / 1e9;
    const ok = u === Number(p.units);
    if (!ok || Number(p.free) > 0 || i % 20 === 0) console.log(i, t.digest, 'free', p.free, 'cells', p.cells.length, 'used', rp.used, 'units', p.units, 'js', u, ok ? 'OK' : 'MISMATCH', t.effects.gasUsed.computationCost);
    if (i % 25 === 0) console.log(i, 'bet', bet.toFixed(2), 'won', won.toFixed(3));
  } catch (err) { console.log('err', (err as Error).message); }
}
console.log('done bet', bet, 'won', won);
