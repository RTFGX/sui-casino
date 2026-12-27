// Compares the contracts, the simulator and the code of the site on the same rounds.
// Runs the dump_* tests of casino/tests/seven_tests.move and replays every round: node check.mjs [game ...]
import { execFile, execFileSync } from 'child_process';
import { promisify } from 'util';
import { replay } from '../../../web/src/slots/seven/games.ts';
const dir = new URL('.', import.meta.url).pathname, casino = dir + '../../../casino', bin = '/tmp/seven-check';
execFileSync('node', ['gen.mjs'], { cwd: dir });
execFileSync('gcc', ['-O2', '-w', '-o', bin, 'sim.c', '-lm'], { cwd: dir });
const all = ['pearl', 'pearl_buy', 'honey', 'honey_buy', 'fjord', 'fjord_buy', 'caravan', 'gelato', 'gelato_buy', 'cats', 'cats_buy', 'tea', 'tea_buy'];
const only = process.argv.slice(2);
let bad = 0;
const runTest = promisify(execFile);
const args = ['move', 'test', '-e', 'testnet', '-i', '500000000000000', '-t', '4'];
const { stdout } = await runTest('sui', [...args, only.length === 1 ? `dump_${only[0]}` : 'dump_'], { cwd: casino, maxBuffer: 1 << 30 }).catch((e) => { console.error(e.stdout?.slice(-3000), e.stderr?.slice(-3000)); process.exit(1); });
// Tests run in parallel, but each prints its rounds one after another in one block of lines per round.
const rounds = [...stdout.matchAll(/game: (\d+),\s+units: (\d+),\s+free: (\d+),\s+cells: 0x([0-9a-f]*)/g)].map((m) => ({ game: all[+m[1]], units: +m[2], free: +m[3], cells: m[4].match(/../g).map((h) => parseInt(h, 16)) }));
for (const name of all) {
  const list = rounds.filter((r) => r.game === name);
  if (!list.length) { if (!only.length || only.includes(name)) { bad++; console.log(name, 'no rounds'); } continue; }
  const [game, buy] = name.split('_');
  const c = execFileSync(bin, [game, 'replay', ...(buy ? ['buy'] : [])], { input: list.map((r) => `${r.cells.length} ${r.cells.join(' ')}`).join('\n'), maxBuffer: 1 << 28 }).toString().trim().split('\n').map((l) => l.split(' ').map(Number));
  let diff = 0;
  list.forEach((r, i) => {
    const js = replay(game, r.cells, !!buy), units = Math.min(r.units, 500_000);
    const ok = c[i][0] === units && c[i][1] === r.free && c[i][2] === 1 && js.units === units && js.free === r.free && js.used === r.cells.length;
    if (!ok && diff++ < 3) console.log(name, i, 'move', units, r.free, 'c', c[i], 'site', js.units, js.free, js.used, r.cells.length);
  });
  bad += diff;
  console.log(`${name}: ${list.length} rounds, ${list.filter((r) => r.free).length} with a bonus, ${list.filter((r) => r.units).length} wins, ${diff} differences`);
}
process.exit(bad ? 1 : 0);
