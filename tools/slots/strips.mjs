import { makeStrips } from './book.mjs';
const s = makeStrips(JSON.parse(process.argv[2]));
console.log(s.map(r => r.length + ' ' + r.join(' ')).join('\n'));
