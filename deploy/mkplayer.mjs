// Creates a funded throwaway key for browser tests. Usage: node mkplayer.mjs <file> <mist>
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import fs from 'fs';
const ks = JSON.parse(fs.readFileSync(process.env.HOME + '/.sui/sui_config/sui.keystore'));
const admin = Ed25519Keypair.fromSecretKey(Buffer.from(ks[0], 'base64').subarray(1));
const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
const [file, mist] = process.argv.slice(2);
const kp = new Ed25519Keypair(); fs.writeFileSync(file, kp.getSecretKey());
const tx = new Transaction(); tx.transferObjects([coinWithBalance({ balance: BigInt(mist) })], kp.toSuiAddress());
const r = await client.signAndExecuteTransaction({ transaction: tx, signer: admin });
await client.waitForTransaction({ digest: (r.Transaction || r.FailedTransaction).digest });
console.log(kp.toSuiAddress());
