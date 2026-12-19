import sys, json, urllib.request, urllib.parse, os
from multiprocessing import Pool
from argon2.low_level import hash_secret_raw, Type
F = "https://faucet.testnet.sui.io"
def get(url):
    return json.load(urllib.request.urlopen(url, timeout=30))
def work(args):
    pre, start, step, thr, n = args
    for nonce in range(start, start + n * step, step):
        h = hash_secret_raw((pre + str(nonce)).encode(), b"sui-faucet-pow-1", 1, 8192, 1, 32, Type.D, 19)
        if int.from_bytes(h[:8], "big") < thr:
            return nonce, h.hex()
    return None
def main(rcpt):
    c = get(F + "/v3/challenge?" + urllib.parse.urlencode({"recipient": rcpt}))
    print({k: v for k, v in c.items() if k not in ("randomBytes",)}, file=sys.stderr)
    pre = "\n".join(["sui-faucet-pow/1", c["chainId"], str(c["checkpointSeq"]), c["checkpointDigest"], c.get("randomBytes") or "", c["faucetAddress"], c["recipient"], ""])
    thr = int(c["threshold"])
    P = 8; base = 0
    with Pool(P) as pool:
        while True:
            res = pool.map(work, [(pre, base + i, P, thr, 500) for i in range(P)])
            hits = [r for r in res if r]
            if hits: break
            base += P * 500
    nonce, hx = hits[0]
    body = json.dumps({"recipient": c["recipient"], "checkpointSeq": str(c["checkpointSeq"]), "nonce": str(nonce), "hashHex": hx}).encode()
    req = urllib.request.Request(F + "/v3/gas", data=body, headers={"Content-Type": "application/json"})
    try:
        print(urllib.request.urlopen(req, timeout=60).read().decode())
    except urllib.error.HTTPError as e:
        print(e.code, e.read().decode())
main(sys.argv[1])
