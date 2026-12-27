// Shared by the deploy scripts: ids, admin key, client and "send and wait".
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import fs from 'fs';

export const ids = JSON.parse(fs.readFileSync(new URL('./ids.json', import.meta.url)));
export const saveIds = () => fs.writeFileSync(new URL('./ids.json', import.meta.url), JSON.stringify(ids));
export const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
const ks = JSON.parse(fs.readFileSync(process.env.HOME + '/.sui/sui_config/sui.keystore'));
export const admin = Ed25519Keypair.fromSecretKey(Buffer.from(ks[0], 'base64').subarray(1));

/** Executes a transaction, waits for it and returns it. Throws if it failed. */
export async function run(tx, signer = admin) {
  const r = await client.signAndExecuteTransaction({ transaction: tx, signer, include: { effects: true, events: true, objectTypes: true } });
  const t = r.Transaction || r.FailedTransaction;
  if (!t.status.success) throw new Error(`${t.digest}: ${t.status.error?.message}`);
  await client.waitForTransaction({ digest: t.digest });
  return t;
}
/** Objects of a transaction as [id, type]. */
export const objects = (t) => Object.entries(t.objectTypes || {});
