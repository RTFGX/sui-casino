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
if (cmd === 'fund') tx.moveCall({ target: `${P}::casino::fund`, arguments: [tx.object(ids.house), coinWithBalance({ balance: BigInt(a1) })] });
if (cmd === 'maxbet') tx.moveCall({ target: `${P}::casino::set_max_bet`, arguments: [tx.object(ids.adminCap), tx.object(ids.house), tx.pure.u64(BigInt(a1))] });
// Affiliate terms in basis points: turnover share of the edge, RevShare, RevShare limit.
if (cmd === 'affterms') tx.moveCall({ target: `${L}::casino::set_affiliate_terms`, arguments: [tx.object(ids.adminCap), tx.object(ids.house), ...[a1, a2, a3].map((v) => tx.pure.u64(BigInt(v)))] });
// Switches off all package versions below a1 (cannot be undone).
if (cmd === 'minversion') tx.moveCall({ target: `${L}::casino::set_min_version`, arguments: [tx.object(ids.adminCap), tx.object(ids.house), tx.pure.u64(BigInt(a1))] });
if (cmd === 'flip') tx.moveCall({ target: `${L}::casino::coin_flip`, arguments: [tx.object(ids.house), tx.object.random(), coinWithBalance({ balance: BigInt(a1) }), tx.pure.u8(Number(a2))] });
if (cmd === 'dice') tx.moveCall({ target: `${L}::casino::dice`, arguments: [tx.object(ids.house), tx.object.random(), coinWithBalance({ balance: BigInt(a1) }), tx.pure.u8(Number(a2))] });
if (cmd === 'crash') tx.moveCall({ target: `${L}::casino::crash`, arguments: [tx.object(ids.house), tx.object.random(), coinWithBalance({ balance: BigInt(a1) }), tx.pure.u64(BigInt(a2))] });
if (cmd === 'atlas') { tx.setGasBudget(200_000_000); tx.moveCall({ target: `${L}::star_atlas::spin`, arguments: [tx.object(ids.house), tx.object.random(), coinWithBalance({ balance: BigInt(a1) })] }); }
if (cmd === 'buy') { tx.setGasBudget(200_000_000); tx.moveCall({ target: `${L}::star_atlas::buy_bonus`, arguments: [tx.object(ids.house), tx.object.random(), coinWithBalance({ balance: BigInt(a1) * 575n / 10n }), tx.pure.u64(BigInt(a1))] }); }
const r = await client.signAndExecuteTransaction({ transaction: tx, signer: kp, include: { effects: true, events: true } });
const t = r.Transaction || r.FailedTransaction;
console.log(cmd, t.digest, t.status.success, t.status.error?.message || '', JSON.stringify(t.effects?.gasUsed), JSON.stringify((t.events||[]).map(e=>e.json)));
