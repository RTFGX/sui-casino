import { argon2d } from 'hash-wasm';

// Grinds nonces start, start+step, ... until the Argon2d hash is below threshold.
self.onmessage = async (e: MessageEvent<{ pre: string; start: number; step: number; threshold: string }>) => {
  const { pre, start, step } = e.data;
  const thr = BigInt(e.data.threshold);
  const salt = new TextEncoder().encode('sui-faucet-pow-1');
  for (let nonce = start, n = 0; ; nonce += step, n++) {
    const h = (await argon2d({
      password: pre + nonce, salt, parallelism: 1, iterations: 1, memorySize: 8192, hashLength: 32, outputType: 'binary',
    })) as Uint8Array;
    let v = 0n;
    for (let i = 0; i < 8; i++) v = (v << 8n) | BigInt(h[i]);
    if (v < thr) {
      const hex = Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('');
      self.postMessage({ done: true, nonce: String(nonce), hashHex: hex });
      return;
    }
    if (n % 25 === 24) self.postMessage({ done: false, count: 25 });
  }
};
