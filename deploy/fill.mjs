// Fills the house bank from the testnet faucet up to TARGET SUI (admin keeps ~3 SUI for gas).
import { execSync } from 'child_process';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import fs from 'fs';
const TARGET = BigInt(process.argv[2] || 202) * 1_000_000_000n;
const ADMIN = '0xc8f7f7f5ba4c1484dcfb226045d19ca65b60113276020b4341210cf21fb7453a';
const ids = JSON.parse(fs.readFileSync(new URL('./ids.json', import.meta.url)));
const c = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
const bank = async () => BigInt((await c.core.getObject({ objectId: ids.house, include: { json: true } })).object.json.bank);
const bal = async () => BigInt((await c.core.getBalance({ owner: ADMIN })).balance.balance);
for (;;) {
  const b = await bank(), a = await bal();
  console.log(new Date().toISOString(), 'bank', Number(b) / 1e9, 'admin', Number(a) / 1e9);
  if (b >= TARGET) { console.log('DONE'); break; }
  const need = TARGET - b, spare = a - 3_000_000_000n;
  if (spare >= 10_000_000_000n || (spare > 0n && spare >= need)) {
    const amt = spare < need ? spare : need;
    try { execSync('node merge.mjs', { cwd: new URL('.', import.meta.url).pathname }); } catch {}
    try { console.log(execSync(`node admin.mjs fund ${amt}`, { cwd: new URL('.', import.meta.url).pathname }).toString().split('\n').find((l) => l.startsWith('fund'))?.slice(0, 80)); } catch (e) { console.log('fund failed', String(e).slice(0, 200)); }
    continue;
  }
  try { execSync(`timeout 180 python3 ../tools/faucet.py ${ADMIN}`, { cwd: new URL('.', import.meta.url).pathname, stdio: 'ignore' }); } catch { await new Promise((r) => setTimeout(r, 5000)); }
}
