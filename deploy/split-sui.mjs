// Moves <MIST> of a wallet's SUI from its coins to its address balance (test setup for e2e/split-gas.mjs).
// KEY=<suiprivkey...> node split-sui.mjs <MIST>
import { Transaction } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { client } from './lib.mjs';
const kp = Ed25519Keypair.fromSecretKey(process.env.KEY), owner = kp.toSuiAddress();
const amount = process.argv[2];
if (Number(amount) > 0) {
  const tx = new Transaction();
  const [c] = tx.splitCoins(tx.gas, [amount]);
  tx.moveCall({ target: '0x2::coin::send_funds', typeArguments: ['0x2::sui::SUI'], arguments: [c, tx.pure.address(owner)] });
  const r = await client.signAndExecuteTransaction({ transaction: tx, signer: kp });
  await client.waitForTransaction({ digest: (r.Transaction ?? r.FailedTransaction).digest });
}
const { balance } = await client.core.getBalance({ owner, coinType: '0x2::sui::SUI' });
console.log({ coins: balance.coinBalance, address: balance.addressBalance });
