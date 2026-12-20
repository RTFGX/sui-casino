// Upgrade the casino package (adds new modules). Usage: node upgrade.mjs
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction, UpgradePolicy } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import fs from 'fs';
const ids = JSON.parse(fs.readFileSync('ids.json'));
const ks = JSON.parse(fs.readFileSync(process.env.HOME + '/.sui/sui_config/sui.keystore'));
const kp = Ed25519Keypair.fromSecretKey(Buffer.from(ks[0], 'base64').subarray(1));
const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
const { modules, dependencies, digest } = JSON.parse(fs.readFileSync('bytecode.json'));
const latest = ids.latest || ids.package;
const tx = new Transaction(); tx.setGasBudget(1_500_000_000);
const ticket = tx.moveCall({ target: '0x2::package::authorize_upgrade', arguments: [tx.object(ids.upgradeCap), tx.pure.u8(UpgradePolicy.COMPATIBLE), tx.pure.vector('u8', digest)] });
const receipt = tx.upgrade({ modules, dependencies, package: latest, ticket });
tx.moveCall({ target: '0x2::package::commit_upgrade', arguments: [tx.object(ids.upgradeCap), receipt] });
const r = await client.signAndExecuteTransaction({ transaction: tx, signer: kp, include: { effects: true, objectTypes: true } });
const t = r.Transaction || r.FailedTransaction;
console.log(t.digest, t.status.success, t.status.error?.message || '', JSON.stringify(t.effects?.gasUsed));
const pkgs = Object.entries(t.objectTypes || {}).filter(([, v]) => v === 'package');
console.log('packages', JSON.stringify(pkgs));
for (const [id] of pkgs) if (id !== ids.package && t.status.success) { ids.latest = id; fs.writeFileSync('ids.json', JSON.stringify(ids)); console.log('latest', id); }
