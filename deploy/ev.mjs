import { SuiGrpcClient } from '@mysten/sui/grpc';
import fs from 'fs';
const ids = JSON.parse(fs.readFileSync('ids.json'));
const c = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
const r = await c.core.listEvents({ filter: { eventType: `${ids.package}::casino::BetSettled` }, limit: 50, order: 'descending', startCheckpoint: '419865000' }).catch(e => ({ err: e.message }));
if (r.err) { console.log(r.err); process.exit(); }
for (const e of r.events) { const j = e.json; if (j.game == 0) console.log(e.checkpoint, j.player.slice(0, 8), 'pick', j.choice, 'result', j.result, j.won); }
