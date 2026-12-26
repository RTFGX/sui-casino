// Affiliate smoke test on testnet. Usage: node aff.mjs stats <addr> | node aff.mjs play <n>
// "play": a throwaway player (key in aff-player.key) is referred by the admin and bets dice.
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { bcs } from '@mysten/sui/bcs';
import fs from 'fs';
const ids = JSON.parse(fs.readFileSync('ids.json'));
const ks = JSON.parse(fs.readFileSync(process.env.HOME + '/.sui/sui_config/sui.keystore'));
const admin = Ed25519Keypair.fromSecretKey(Buffer.from(ks[0], 'base64').subarray(1));
const client = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
const P = ids.latest;
async function stats(addr) {
  const tx = new Transaction(); tx.setSender(addr);
  tx.moveCall({ target: `${P}::casino::affiliate_stats`, arguments: [tx.object(ids.house), tx.pure.address(addr)] });
  tx.moveCall({ target: `${P}::casino::affiliate_share`, arguments: [tx.object(ids.house)] });
  const r = await client.simulateTransaction({ transaction: tx, include: { commandResults: true } });
  const v = r.commandResults[0].returnValues.map((x) => bcs.u64().parse(x.bcs));
  return { players: v[0], bets: v[1], wagered: v[2], wonByPlayers: v[3], claimable: v[4], claimed: v[5], shareBps: bcs.u64().parse(r.commandResults[1].returnValues[0].bcs) };
}
async function run(signer, tx) {
  const r = await client.signAndExecuteTransaction({ transaction: tx, signer, include: { effects: true, events: true } });
  const t = r.Transaction || r.FailedTransaction;
  await client.waitForTransaction({ digest: t.digest });
  return t;
}
const [cmd, arg] = process.argv.slice(2);
if (cmd === 'stats') console.log(await stats(arg || admin.toSuiAddress()));
if (cmd === 'play') {
  let pk;
  if (fs.existsSync('aff-player.key')) pk = Ed25519Keypair.fromSecretKey(fs.readFileSync('aff-player.key', 'utf8').trim());
  else { pk = new Ed25519Keypair(); fs.writeFileSync('aff-player.key', pk.getSecretKey()); }
  const pa = pk.toSuiAddress();
  console.log('player', pa);
  const fund = new Transaction();
  fund.transferObjects([coinWithBalance({ balance: 400_000_000 })], pa);
  let t = await run(admin, fund); console.log('funded', t.status.success, t.digest);
  for (let i = 0; i < Number(arg || 4); i++) {
    const tx = new Transaction();
    if (i === 0) tx.moveCall({ target: `${P}::casino::bind_referrer`, arguments: [tx.object(ids.house), tx.pure.address(admin.toSuiAddress())] });
    tx.moveCall({ target: `${P}::casino::dice`, arguments: [tx.object(ids.house), tx.object.random(), coinWithBalance({ balance: 50_000_000 }), tx.pure.u8(50)] });
    t = await run(pk, tx);
    console.log('bet', i, t.status.success, t.status.error?.message || '', t.digest);
  }
  console.log(await stats(admin.toSuiAddress()));
}
if (cmd === 'claim') {
  const tx = new Transaction();
  tx.moveCall({ target: `${P}::casino::claim_commission`, arguments: [tx.object(ids.house)] });
  const t = await run(admin, tx); console.log('claim', t.status.success, t.status.error?.message || '', t.digest);
  console.log(await stats(admin.toSuiAddress()));
}
