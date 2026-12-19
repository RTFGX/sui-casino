import { SuiGrpcClient } from '@mysten/sui/grpc';
const c = new SuiGrpcClient({ network: 'testnet', baseUrl: 'https://fullnode.testnet.sui.io:443' });
console.log(JSON.stringify(await c.core.getBalance({ owner: process.argv[2] })));
