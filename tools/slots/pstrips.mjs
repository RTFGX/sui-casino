import { makeStrips } from './prism.mjs';
const [a, b] = JSON.parse(process.argv[2]); // a: outer reels counts, b: middle reels counts
const s = makeStrips([a, b, b, b, a]);
console.log(s.map(r => r.length + ' ' + r.join(' ')).join('\n'));
