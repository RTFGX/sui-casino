// Testnet faucet with the v3 proof-of-work API (https://faucet.sui.io/how-to-use/).
const FAUCET = 'https://faucet.testnet.sui.io';

type Challenge = {
  version: number; chainId: string; checkpointSeq: string; checkpointDigest: string; randomBytes?: string;
  faucetAddress: string; recipient: string; threshold: string; difficulty: string; windowSeconds: number; amountMist: string;
};

async function solve(c: Challenge, onProgress: (done: number, expected: number) => void, signal: AbortSignal) {
  const pre = ['sui-faucet-pow/1', c.chainId, c.checkpointSeq, c.checkpointDigest, c.randomBytes ?? '', c.faucetAddress, c.recipient, ''].join('\n');
  const n = Math.max(1, Math.min(8, navigator.hardwareConcurrency || 2));
  const workers = Array.from({ length: n }, () => new Worker(new URL('./powWorker.ts', import.meta.url), { type: 'module' }));
  let count = 0;
  const stop = () => workers.forEach((w) => w.terminate());
  try {
    return await new Promise<{ nonce: string; hashHex: string }>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('timeout')));
      workers.forEach((w, i) => {
        w.onmessage = (e) => {
          if (e.data.done) resolve(e.data);
          else { count += e.data.count; onProgress(count, Number(c.difficulty)); }
        };
        w.onerror = (err) => reject(new Error(err.message || 'worker error'));
        w.postMessage({ pre, start: i, step: n, threshold: c.threshold });
      });
    });
  } finally {
    stop();
  }
}

export async function requestTestSui(recipient: string, onProgress: (done: number, expected: number) => void) {
  const t0 = performance.now();
  let total = 0;
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = await fetch(`${FAUCET}/v3/challenge?recipient=${encodeURIComponent(recipient)}`);
    const c: Challenge = await r.json();
    if (!r.ok || c.version !== 1) throw new Error((c as unknown as { error?: string }).error || 'Кран недоступен');
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), Math.max(20, c.windowSeconds - 5) * 1000);
    let proof;
    try {
      proof = await solve(c, (d, e) => { total = d; onProgress(d, e); }, ctl.signal);
      console.info('faucet pow', total, 'hashes', ((performance.now() - t0) / 1000).toFixed(1), 's');
    } catch (e) {
      if (ctl.signal.aborted) continue; // challenge got stale, take a fresh one
      throw e;
    } finally {
      clearTimeout(timer);
    }
    const res = await fetch(`${FAUCET}/v3/gas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipient: c.recipient, checkpointSeq: c.checkpointSeq, ...proof }),
    });
    const body = await res.json();
    if (body.status === 'success') return { digest: body.digest as string, amount: Number(body.amountMist) };
    if (body.code === 'stale_checkpoint') continue;
    throw new Error(body.error || body.code || 'Кран отказал');
  }
  throw new Error('Не успели решить задачу крана, попробуйте ещё раз');
}
