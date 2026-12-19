import { SuiGrpcClient } from '@mysten/sui/grpc';
const c = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
const r = await c.core.getTransaction({ digest: process.argv[2], include: { objectTypes: true, effects: true, events: true } });
const t = r.Transaction;
console.log(JSON.stringify(t.objectTypes, null, 1));
console.log(JSON.stringify(t.effects.gasUsed));
console.log(JSON.stringify((t.events||[]).map(e=>({type:e.eventType, json:e.json}))));
