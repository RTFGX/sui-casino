import { useEffect, useRef, useState } from 'react';
import { COLS, MAX_BET, MAX_WIN_X, MULT, ORB, OracleBcs, PAY, ROWS, RTP, SCAT, SCATTER, demoOracle, idx, playOracle, type SpinPlay } from './oracleMath';
import { ORACLE_IMG, ORACLE_NAME, orbTone } from './oracleArt';
import { slotSfx } from './slotSound';
import { tone, noise } from '../sound';
import { BigWin, MIST, SlotBar, fmtSui, lowFundsText, missingFunds, slotMaxBet, useCountUp, useTimeline, type SlotCtx } from './slotKit';

type Tile = { id: number; v: number; c: number; r: number; y: number; st: '' | 'win' | 'pop' | 'glow' | 'hit'; d: number; anim: boolean; gone?: boolean };
let nextId = 1;
const frame = () => new Promise<void>((res) => requestAnimationFrame(() => requestAnimationFrame(() => res())));
const START = [0, 3, 5, 1, 2, 4, 6, 0, 8, 3, 1, 2, 7, 0, 4, 2, 5, 1, 3, 6, 0, 1, 4, 2, 8, 0, 3, 5, 1, 2];
// Symbols streaming through the columns until the chain answers: 9 per column, drawn twice for a seamless loop.
const RAIN = Array.from({ length: COLS }, (_, c) => { const t = Array.from({ length: SCATTER }, (_, k) => (k * [7, 5, 4, 2, 7, 5][c] + c * 4) % SCATTER); return [...t, ...t]; });
const RAIN_IN = 650; // ms until the stream fills every column (see .og-rain in slots.css)
const thud = (c: number) => { tone(120 - c * 4, 0.1, { gain: 0.09, slide: 60 }); noise(0.04, 1800, 600, 0.03); };
const pop = () => { noise(0.18, 900, 5000, 0.07); tone(880, 0.12, { type: 'triangle', gain: 0.05, slide: 1760 }); };
const orbSound = (k: number) => { tone(660 + k * 110, 0.25, { gain: 0.1 }); tone(1320 + k * 220, 0.2, { type: 'triangle', gain: 0.05, delay: 0.04 }); };

export function OracleSlot({ ctx }: { ctx: SlotCtx }) {
  const [tiles, setTiles] = useState<Tile[]>(() => START.map((v, k) => ({ id: nextId++, v, c: Math.floor(k / ROWS), r: k % ROWS, y: k % ROWS, st: '', d: 0, anim: false })));
  const [rain, setRain] = useState<'' | 'in' | 'out'>('');
  const [bet, setBet] = useState(0.01);
  const [spinning, setSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [auto, setAuto] = useState(0);
  const [labels, setLabels] = useState<string[]>([]);
  const [hud, setHud] = useState<{ fs?: { i: number; total: number }; mult?: number; multPulse?: number; spinWin?: number; x?: number } | null>(null);
  const [ov, setOv] = useState<{ kind: 'intro' | 'retrigger' | 'summary'; text?: string; amount?: number } | null>(null);
  const [big, setBig] = useState<{ amount: number; x: number } | null>(null);
  const [info, setInfo] = useState(false);
  const [err, setErr] = useState('');
  const [last, setLast] = useState<{ digest: string; payout: number; bet: number; capped: boolean } | null>(null);
  const win = useCountUp();
  const tl = useTimeline(turbo);
  const autoRef = useRef(0);
  useEffect(() => { autoRef.current = auto; }, [auto]);
  const bigDone = useRef<(() => void) | null>(null);
  const cur = useRef(tiles);
  const put = (t: Tile[]) => { cur.current = t; setTiles(t); };

  const maxBet = slotMaxBet(ctx, MAX_BET);
  const effBet = bet > maxBet && maxBet >= 0.01 ? Math.floor(maxBet * 100) / 100 : bet;

  const fallOut = () => put(cur.current.map((t) => ({ ...t, y: t.r + ROWS + 1, anim: true, d: t.c * 35 + (ROWS - t.r) * 15, st: '', gone: true })));

  /** The old board (or the stream of symbols) falls out, a new board drops in column by column. */
  const dropBoard = async (grid: number[], fromRain = false) => {
    if (!fromRain) { fallOut(); await tl.sleep(320); }
    const fresh: Tile[] = grid.map((v, k) => { const c = Math.floor(k / ROWS), r = k % ROWS; return { id: nextId++, v, c, r, y: r - ROWS - 1, st: '', d: 0, anim: false }; });
    put(fresh);
    await frame();
    const hurry = tl.hurried();
    const lag = fromRain && !hurry ? 110 : 0; // lets the stream leave the column first
    if (fromRain) setRain(hurry ? '' : 'out');
    put(fresh.map((t) => ({ ...t, y: t.r, anim: true, d: hurry ? 0 : lag + t.c * (turbo ? 45 : 80) + (ROWS - 1 - t.r) * 28 })));
    for (let c = 0; c < COLS; c++) setTimeout(() => thud(c), (hurry ? 0 : lag + c * (turbo ? 45 : 80)) + 380);
    const sc = grid.map((v, k) => (v === SCATTER ? Math.floor(k / ROWS) : -1)).filter((c) => c >= 0);
    sc.forEach((c, n) => setTimeout(() => slotSfx.special(n), lag + c * (turbo ? 45 : 80) + 420));
    const orbs = grid.map((v, k) => (v >= ORB ? Math.floor(k / ROWS) : -1)).filter((c) => c >= 0);
    orbs.forEach((c, n) => setTimeout(() => orbSound(n), lag + c * (turbo ? 45 : 80) + 440));
    await tl.sleep(hurry ? 300 : lag + COLS * (turbo ? 45 : 80) + 560);
    if (fromRain) setRain('');
  };

  /** Plays the tumbles of one spin; returns pay units (1/100 bet) before multipliers. */
  const tumbles = async (sp: SpinPlay, betMist: number, base: number, mult: number) => {
    let pay = 0;
    for (const s of sp.steps) {
      put(cur.current.map((t) => ({ ...t, st: s.remove[idx(t.c, t.r)] ? 'win' : '', anim: false })));
      setLabels(s.wins.map((w) => `${w.count} × ${ORACLE_NAME[w.sym]} · ${fmtSui((w.pay * betMist) / 100 / MIST, 4)} SUI`));
      slotSfx.smallWin();
      pay += s.wins.reduce((a, w) => a + w.pay, 0);
      setHud((h) => ({ ...h, spinWin: (pay * betMist) / 100 / MIST }));
      win.to(((base + pay * Math.max(1, mult)) * betMist) / 100 / MIST, 600);
      await tl.sleep(850);
      put(cur.current.map((t) => (s.remove[idx(t.c, t.r)] ? { ...t, st: 'pop' } : t)));
      pop();
      await tl.sleep(300);
      // survivors fall, new tiles drop from above
      const keep = cur.current.filter((t) => !s.remove[idx(t.c, t.r)]);
      const next: Tile[] = [];
      for (let k = 0; k < COLS * ROWS; k++) {
        const c = Math.floor(k / ROWS), r = k % ROWS;
        if (s.fresh[k]) next.push({ id: nextId++, v: s.after[k], c, r, y: r - s.fall[k], st: '', d: 0, anim: false });
        else {
          const old = keep.find((t) => t.c === c && t.r === r - s.fall[k])!;
          next.push({ ...old, r, st: '', anim: false });
        }
      }
      put(next);
      await frame();
      put(next.map((t) => ({ ...t, y: t.r, anim: true, d: t.c * 40 + (ROWS - 1 - t.r) * 20 })));
      const cols = new Set(next.filter((t) => t.y !== t.r || s.fresh[idx(t.c, t.r)]).map((t) => t.c));
      [...cols].forEach((c) => setTimeout(() => thud(c), c * 40 + 360));
      next.forEach((t, k) => { if (s.fresh[idx(t.c, t.r)] && t.v >= ORB) setTimeout(() => orbSound(k % 5), t.c * 40 + 380); });
      setLabels([]);
      await tl.sleep(700);
    }
    return pay;
  };

  const spin = async () => {
    if (spinning || (!ctx.connected && !ctx.demo)) return;
    const betMist = Math.round(effBet * MIST);
    // autoplay does not go through the disabled button
    if (missingFunds(ctx, 'oracle', betMist)) { setAuto(0); return; }
    setErr(''); setLabels([]); setLast(null); setHud(null); win.set(0); tl.reset();
    setSpinning(true);
    slotSfx.spinStart();
    // the board starts moving at once and keeps moving until the chain answers
    const before = cur.current.map((t) => t.v);
    fallOut();
    setRain('in');
    const minSpin = new Promise((res) => setTimeout(res, RAIN_IN));
    let ev;
    try {
      const r = ctx.demo
        ? await new Promise<{ digest: string; bcs: Uint8Array }>((res) => setTimeout(() => res({ digest: 'demo', bcs: demoOracle(betMist, ctx.demo === 'fs') }), 700))
        : await ctx.run('oracle::spin', BigInt(betMist), 'oracle::OracleSpin');
      const p = OracleBcs.parse(r.bcs);
      ev = { digest: r.digest, bet: Number(p.bet), cells: p.cells.map(Number), free: Number(p.free), payout: Number(p.payout), capped: p.capped };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(/reject|cancel/i.test(msg) ? 'Подпись отменена.' : /insufficient|balance|gas/i.test(msg) ? 'Недостаточно SUI на ставку и комиссию. Нажмите «Получить SUI» вверху.' : msg);
      setAuto(0);
      await minSpin;
      await dropBoard(before, true); // no round was played: the previous board comes back
      slotSfx.spinEnd(); setSpinning(false);
      return;
    }
    await minSpin;
    const round = playOracle(ev.cells, ev.free);
    const bm = ev.bet;
    const toSui = (u: number) => (u * bm) / 100 / MIST;
    let total = 0; // units so far

    const orbsApply = async (sp: SpinPlay, multBefore: number, fs: boolean) => {
      // light up orbs one by one, then multiply
      const orbs = cur.current.filter((t) => t.v >= ORB);
      let acc = fs ? multBefore : 0;
      for (const o of orbs) {
        put(cur.current.map((t) => (t.id === o.id ? { ...t, st: 'hit' } : t)));
        acc += MULT[o.v - ORB];
        orbSound(3);
        setHud((h) => ({ ...h, mult: acc, multPulse: Date.now() }));
        await tl.sleep(420);
      }
      return fs ? sp.totalMult : sp.msum;
    };

    // paid spin
    await dropBoard(round.spins[0].first, true);
    slotSfx.spinEnd();
    const b = round.spins[0];
    const bpay = await tumbles(b, bm, 0, 1);
    total = bpay;
    if (bpay > 0 && b.msum > 0) {
      const m = await orbsApply(b, 0, false);
      setLabels([`${fmtSui(toSui(bpay), 4)} × ${m} = ${fmtSui(toSui(bpay * m), 4)} SUI`]);
      slotSfx.retrigger();
      total = bpay * m;
      await win.to(toSui(total), 800);
      await tl.sleep(900);
      setLabels([]);
    }
    if (b.scat >= 4) {
      put(cur.current.map((t) => ({ ...t, st: t.v === SCATTER ? 'glow' : '' })));
      setLabels([`${b.scat} × Оракул · ${fmtSui(toSui(SCAT[Math.min(6, b.scat)]), 4)} SUI`]);
      slotSfx.trigger();
      total += SCAT[Math.min(6, b.scat)];
      await win.to(toSui(total), 600);
      await tl.sleep(1600);
      setLabels([]);
      setOv({ kind: 'intro', text: '15 бесплатных вращений' });
      await tl.sleep(2300);
      setOv(null);
      let left = 15, done = 0, shownTotal = 15;
      for (let k = 1; k < round.spins.length; k++) {
        const sp = round.spins[k];
        left--; done++;
        tl.reset(); // a tap hurries only the current step
        const before = round.spins[k - 1].totalMult;
        setHud({ fs: { i: k, total: shownTotal }, mult: before });
        await dropBoard(sp.first);
        const pay = await tumbles(sp, bm, total, Math.max(1, before));
        if (pay > 0 && sp.msum > 0) {
          await orbsApply(sp, before, true);
          setLabels([`${fmtSui(toSui(pay), 4)} × ${sp.totalMult} = ${fmtSui(toSui(pay * sp.totalMult), 4)} SUI`]);
          slotSfx.retrigger();
          await tl.sleep(700);
        }
        total += sp.units;
        await win.to(toSui(total), 600);
        setLabels([]);
        if (sp.scat >= 3 && done + left + 5 <= 50) {
          left += 5; shownTotal += 5;
          setHud({ fs: { i: k, total: shownTotal }, mult: sp.totalMult });
          setOv({ kind: 'retrigger', text: '+5 бесплатных вращений' });
          slotSfx.retrigger();
          await tl.sleep(1500);
          setOv(null);
        }
        await tl.sleep(250);
      }
      setOv({ kind: 'summary', amount: ev.payout / MIST, text: `Бесплатные вращения: ${ev.free}` });
      slotSfx.summary();
      await tl.sleep(2600);
      setOv(null);
      setHud(null);
    } else if (b.scat > 0) {
      put(cur.current.map((t) => ({ ...t, st: '' })));
    }

    win.set(ev.payout / MIST);
    const x = ev.payout / ev.bet;
    if (x >= 15) await new Promise<void>((res) => { bigDone.current = res; setBig({ amount: ev.payout / MIST, x }); });
    setLast({ digest: ev.digest, payout: ev.payout, bet: ev.bet, capped: ev.capped });
    setSpinning(false);
    if (!ctx.demo) ctx.after(ev.digest);
    if (autoRef.current > 0) setAuto((a) => a - 1);
  };

  useEffect(() => {
    if (auto > 0 && !spinning) { const t = setTimeout(() => { if (autoRef.current > 0) spin(); }, 500); return () => clearTimeout(t); }
  }, [auto, spinning]); // eslint-disable-line react-hooks/exhaustive-deps

  const needSui = missingFunds(ctx, 'oracle', Math.round(effBet * MIST));
  const canSpin = (ctx.connected || !!ctx.demo) && !spinning && !needSui && !ctx.paused && effBet <= maxBet + 1e-9 && effBet >= 0.01;

  return (
    <div className="slot oracle">
      <div className="slot-stage" onClick={() => spinning && tl.skip()}>
        <div className="oracle-sky"><i /><i /><i /></div>
        <div className="slot-head">
          <span className="slot-logo oracle-logo">Небесный оракул</span>
          {hud?.fs ? (
            <span className="slot-fs oracle-fs">Бесплатные вращения <b>{hud.fs.i}</b> из <b>{hud.fs.total}</b></span>
          ) : last && !spinning ? (
            <a className={`slot-verify ${last.payout > 0 ? 'win' : ''}`} href={last.digest === 'demo' ? undefined : `${ctx.explorer}/tx/${last.digest}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              {last.payout > 0 ? `+${fmtSui(last.payout / MIST, 4)} SUI` : `−${fmtSui(last.bet / MIST, 3)} SUI`}{last.digest === 'demo' ? ' · демо' : ' · проверить ↗'}
            </a>
          ) : <span className="slot-sub">8+ одинаковых где угодно · каскады · множители до 500×</span>}
        </div>
        <div className="og-wrap">
          <div className="og-frame">
            <div className="og-grid">
              {rain && RAIN.map((tape, c) => (
                <div key={`rain${c}`} className={`og-rain ${rain}`} style={{ left: `${(c * 100) / COLS}%`, animationDelay: `${rain === 'in' ? 210 + c * 35 : c * (turbo ? 45 : 80)}ms` }}>
                  <div className="og-tape">{tape.map((v, k) => <div key={k}><img src={ORACLE_IMG[v]} alt="" draggable={false} /></div>)}</div>
                </div>
              ))}
              {tiles.map((t) => (
                <div key={t.id} className={`og-tile ${t.st} ${t.gone ? 'gone' : ''}`}
                  style={{ left: `${(t.c * 100) / COLS}%`, top: `${(t.y * 100) / ROWS}%`, transition: t.anim ? undefined : 'none', transitionDelay: t.anim ? `${t.d}ms` : undefined }}>
                  {t.v >= ORB ? (
                    <div className={`orb ${orbTone(MULT[t.v - ORB])}`}><span>×{MULT[t.v - ORB]}</span></div>
                  ) : <img src={ORACLE_IMG[t.v]} alt="" draggable={false} />}
                </div>
              ))}
            </div>
            {labels.length > 0 && <div className="og-labels">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>}
          </div>
          {(hud?.fs || (hud?.mult ?? 0) > 0) && (
            <div className="og-mult" key={hud?.multPulse}>
              <span>{hud?.fs ? 'Общий множитель' : 'Множитель'}</span>
              <b>×{hud?.mult ?? 0}</b>
            </div>
          )}
        </div>
        {ov && (
          <div className="slot-ov oracle-ov">
            {ov.kind === 'intro' && <img className="ov-book" src={ORACLE_IMG[SCATTER]} alt="" />}
            {ov.kind === 'summary' && <p>{ov.text}</p>}
            <h3 className="glow">{ov.kind === 'summary' ? `${fmtSui(ov.amount ?? 0, 4)} SUI` : ov.text}</h3>
            {ov.kind === 'intro' && <p>Каждый множитель в выигрышном вращении прибавляется к общему множителю до конца бонуса.</p>}
          </div>
        )}
        {big && <BigWin amount={big.amount} x={big.x} onClose={() => { setBig(null); bigDone.current?.(); }} />}
      </div>

      <SlotBar bet={effBet} setBet={setBet} maxBet={maxBet} win={win.val} winNote={last?.capped ? 'лимит' : undefined}
        canSpin={canSpin} spinning={spinning} onSpin={() => (spinning ? tl.skip() : spin())} turbo={turbo} setTurbo={setTurbo}
        auto={auto} setAuto={setAuto} onInfo={() => setInfo(true)} connected={ctx.connected || !!ctx.demo} connect={ctx.connect} />
      {err && <p className="err-text slot-err">{err}</p>}
      {!err && !spinning && ctx.connected && needSui > 0 && <p className="hint slot-err">{lowFundsText(needSui)}</p>}
      {maxBet < 0.01 && <p className="hint slot-err">Банк казино сейчас слишком мал для этого слота.</p>}

      {info && (
        <div className="paytable" onClick={() => setInfo(false)}>
          <div className="pt-card" onClick={(e) => e.stopPropagation()}>
            <div className="pt-head"><h3>Небесный оракул: выплаты при ставке {fmtSui(effBet, 3)} SUI</h3><button onClick={() => setInfo(false)} aria-label="Закрыть">×</button></div>
            <div className="pt-grid">
              {[8, 7, 6, 5, 4, 3, 2, 1, 0].map((s) => (
                <div key={s} className="pt-row">
                  <img src={ORACLE_IMG[s]} alt={ORACLE_NAME[s]} />
                  <div>{(['12+', '10–11', '8–9'] as const).map((n, i) => <span key={n}>{n} <b>{fmtSui((PAY[s][2 - i] * effBet) / 100, 4)}</b></span>)}</div>
                </div>
              ))}
              <div className="pt-row wide">
                <img src={ORACLE_IMG[SCATTER]} alt="Оракул" />
                <div>
                  <p>Символы платят, если на поле 8 и больше одинаковых в любом месте. Выигрышные символы исчезают, сверху падают новые, и так пока есть выигрыш.</p>
                  <p>Сферы-множители (×2 … ×500) остаются на поле до конца каскада и умножают выигрыш вращения на сумму своих значений.</p>
                  <p>Оракул платит где угодно: 4 × <b>{fmtSui((SCAT[4] * effBet) / 100, 4)}</b>, 5 × <b>{fmtSui((SCAT[5] * effBet) / 100, 4)}</b>, 6 × <b>{fmtSui((SCAT[6] * effBet) / 100, 4)}</b>. 4 и больше Оракулов дают 15 бесплатных вращений. В них каждая сфера в выигрышном вращении прибавляется к общему множителю, который действует до конца бонуса. 3 Оракула в бонусе добавляют ещё 5 вращений (до 50).</p>
                </div>
              </div>
            </div>
            <p className="pt-foot">Теоретический возврат игроку (RTP) около {RTP}% по симуляции 600 млн раундов (точный перебор для каскадов невозможен). Максимальный выигрыш за раунд {MAX_WIN_X}× ставки, но не больше 10% банка казино. Весь раунд, включая каскады и бонус, решается одной транзакцией со случайным числом Sui.</p>
          </div>
        </div>
      )}
    </div>
  );
}
