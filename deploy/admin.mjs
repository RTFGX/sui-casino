// Settings of House: pause, versions, affiliate terms. Pools and bets: see pool.mjs.
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import fs from 'fs';
const ids = JSON.parse(fs.readFileSync('ids.json'));
const ks = JSON.parse(fs.readFileSync(process.env.HOME + '/.sui/sui_config/sui.keystore'));
const kp = Ed25519Keypair.fromSecretKey(Buffer.from(ks[0], 'base64').subarray(1));
const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
const [cmd, a1, a2, a3] = process.argv.slice(2);
const tx = new Transaction();
const P = ids.package;
const L = ids.latest || ids.package;
// fund / maxbet: the old House bank of v1-v10.
if (cmd === 'fund') tx.moveCall({ target: `${P}::casino::fund`, arguments: [tx.object(ids.house), coinWithBalance({ balance: BigInt(a1) })] });
if (cmd === 'maxbet') tx.moveCall({ target: `${P}::casino::set_max_bet`, arguments: [tx.object(ids.adminCap), tx.object(ids.house), tx.pure.u64(BigInt(a1))] });
// Affiliate terms in basis points: turnover share of the edge, RevShare, RevShare limit.
if (cmd === 'affterms') tx.moveCall({ target: `${L}::casino::set_affiliate_terms`, arguments: [tx.object(ids.adminCap), tx.object(ids.house), ...[a1, a2, a3].map((v) => tx.pure.u64(BigInt(v)))] });
// Switches off all package versions below a1 (cannot be undone).
if (cmd === 'minversion') tx.moveCall({ target: `${L}::casino::set_min_version`, arguments: [tx.object(ids.adminCap), tx.object(ids.house), tx.pure.u64(BigInt(a1))] });
if (cmd === 'pause') tx.moveCall({ target: `${L}::casino::set_paused`, arguments: [tx.object(ids.adminCap), tx.object(ids.house), tx.pure.bool(a1 === '1')] });
const r = await client.signAndExecuteTransaction({ transaction: tx, signer: kp, include: { effects: true, events: true } });
const t = r.Transaction || r.FailedTransaction;
console.log(cmd, t.digest, t.status.success, t.status.error?.message || '', JSON.stringify(t.effects?.gasUsed), JSON.stringify((t.events||[]).map(e=>e.json)));
