// Publishes the play-money coin (testcoin/) and saves its ids.
// Usage: node testcoin.mjs <bytecode.json>
import { Transaction } from '@mysten/sui/transactions';
import fs from 'fs';
import { admin, ids, objects, run, saveIds } from './lib.mjs';
const { modules, dependencies } = JSON.parse(fs.readFileSync(process.argv[2]));
const tx = new Transaction();
const cap = tx.publish({ modules, dependencies });
tx.transferObjects([cap], admin.toSuiAddress());
const o = objects(await run(tx));
const pkg = o.find(([, t]) => t === 'package')[0];
ids.usdc = { type: `${pkg}::tusdc::TUSDC`, faucet: o.find(([, t]) => t.endsWith('::tusdc::Faucet'))[0], currency: o.find(([, t]) => t.includes('::coin_registry::Currency<'))?.[0] };
saveIds();
console.log(ids.usdc);
