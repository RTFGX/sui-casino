import { useEffect, useRef, useState } from 'react';
import { Reels, type ReelsHandle } from './Reels';
import { AtlasBcs, BOOK, BUY_FREE_SPINS, BUY_MIN_CAP_X, BUY_PRICE_X, BUY_RTP, BUY_RTP_MIN, BUY_SPECIALS, buyPriceMist, demoAtlas, demoAtlasBuy, FREE_SPINS, LINES, MAX_BET, MAX_WIN_X, PAY, RTP, SCATTER, STRIPS, evalSpin, freeSchedule, type SpinEval } from './atlasMath';
import { LINE_COLORS, SYM_IMG, SYM_NAME } from './atlasArt';
import { slotSfx } from './slotSound';
import { confetti } from '../fx';
import { BigWin, MIST, SlotBar, fmtSui, lowFundsText, missingFunds, slotMaxBet, useCountUp, useTimeline, type SlotCtx } from './slotKit';


type Show = { cells: Set<string>; lines: number[]; dim: boolean; label?: string } | null;
type Overlay =
  | { kind: 'fs-intro'; count: number }
  | { kind: 'pick'; sym: number; prev: number; k: number; flip: number; done: boolean }
  | { kind: 'retrigger' }
  | { kind: 'summary'; amount: number; spins: number }
  | null;

const key = (r: number, i: number) => `${r}:${i}`;
/** Random screen with exactly 3 atlases and no line wins, shown when a bonus is bought. */
function triggerScreen() {
  for (;;) {
    const s = [0, 1, 2, 3, 4].map(() => Math.floor(Math.random() * 38));
    const e = evalSpin(s);
    if (e.books === 3 && e.lines.length === 0) return s;
  }
}
const INITIAL = [3, 17, 25, 9, 31];

/** Numbered payline markers beside the reels, as on classic line slots: each number sits by the row its line starts (left) or ends (right) on. */
function LineTabs({ side, lit }: { side: 0 | 4; lit: number[] }) {
  return (
    <div className={`line-tabs ${side ? 'r' : 'l'}`} aria-hidden>
      {[0, 1, 2].map((row) => (
        <div key={row} className="lt-row">
          {LINES.map((ln, li) => (ln[side] === row ? (
            <span key={li} className={lit.includes(li) ? 'on' : ''} style={{ ['--c' as string]: LINE_COLORS[li] }}>{li + 1}</span>
          ) : null))}
        </div>
      ))}
    </div>
  );
}

export function AtlasSlot({ ctx }: { ctx: SlotCtx }) {
  const reels = useRef<ReelsHandle>(null);
  const [bet, setBet] = useState(0.01);
  const [spinning, setSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [auto, setAuto] = useState(0);
  const [show, setShow] = useState<Show>(null);
  const [expand, setExpand] = useState<{ sym: number; reels: number[] } | null>(null);
  const [hype, setHype] = useState<{ n: number; sym: number } | null>(null);
  const [tension, setTension] = useState<boolean[]>([false, false, false, false, false]);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [fs, setFs] = useState<{ i: number; total: number; special: number } | null>(null);
  const [big, setBig] = useState<{ amount: number; x: number } | null>(null);
  const [info, setInfo] = useState(false);
  const [buyAsk, setBuyAsk] = useState(false);
  const [err, setErr] = useState('');
  const [last, setLast] = useState<{ digest: string; payout: number; bet: number; capped: boolean } | null>(null);
  const [cycle, setCycle] = useState<{ e: SpinEval; bet: number } | null>(null);
  const win = useCountUp();
  const tl = useTimeline(turbo);
  const autoRef = useRef(0);
  autoRef.current = auto;
  const bigDone = useRef<(() => void) | null>(null);

  const maxBet = slotMaxBet(ctx, MAX_BET);
  useEffect(() => { if (bet > maxBet && maxBet >= 0.01) setBet(Math.floor(maxBet * 100) / 100); }, [maxBet, bet]);

  // After a round, cycle through each winning line with its amount.
  useEffect(() => {
    if (!cycle || spinning || !cycle.e.lines.length) return;
    const items = [...cycle.e.lines];
    let k = 0;
    const showOne = () => {
      const l = items[k % items.length];
      setShow({ cells: new Set(l.cells.map(([r, i]) => key(r, i))), lines: [l.line], dim: true,
        label: `Линия ${l.line + 1}: ${l.count} × ${SYM_NAME[l.sym]} = ${fmtSui((l.pay * cycle.bet) / 10, 4)} SUI` });
      k++;
    };
    const t0 = setTimeout(() => { showOne(); }, 1600);
    const t = setInterval(showOne, 1600);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [cycle, spinning]);

  const stopReels = async (stops: number[], fast: boolean) => {
    // anticipation: with 2+ atlases already visible, the following reels run longer
    const grid = stops.map((s, r) => [0, 1, 2].map((i) => STRIPS[r][(s + i) % 38]));
    const delays: number[] = []; const tens: boolean[] = [];
    let t = 0, books = 0;
    for (let r = 0; r < 5; r++) {
      const ant = books >= 2;
      t += r === 0 ? 0 : ant ? 1100 : fast ? 110 : 200;
      delays.push(tl.hurried() ? r * 40 : t * (turbo ? 0.6 : 1));
      tens.push(ant);
      books += grid[r].filter((s) => s === BOOK).length;
    }
    let landedBooks = 0;
    const anyTension = tens.some(Boolean);
    if (anyTension) setTimeout(() => { setTension(tens); slotSfx.tension(); }, delays[tens.indexOf(true) - 1] + 300);
    await reels.current!.stop(stops, delays, (r) => {
      slotSfx.reelStop(r);
      const nb = grid[r].filter((s) => s === BOOK).length;
      if (nb) { for (let k = 0; k < nb; k++) setTimeout(() => slotSfx.special(landedBooks++), k * 60); }
      if (r === 4) slotSfx.spinEnd();
      setTension((cur) => cur.map((v, i) => (i <= r ? false : v)));
    });
    setTension([false, false, false, false, false]);
  };

  // Shows wins of one evaluated spin, adds them to the running total (in units).
  const presentWins = async (e: SpinEval, betMist: number, runUnits: number) => {
    let units = runUnits;
    const lineUnits = e.lines.reduce((a, l) => a + l.pay, 0) + e.scatter;
    if (lineUnits > 0) {
      const cells = new Set<string>();
      e.lines.forEach((l) => l.cells.forEach(([r, i]) => cells.add(key(r, i))));
      if (e.scatter) e.bookCells.forEach(([r, i]) => cells.add(key(r, i)));
      setShow({ cells, lines: e.lines.map((l) => l.line), dim: true,
        label: e.scatter ? `${e.books} × Атлас: ${fmtSui((e.scatter * betMist) / 10 / MIST, 4)} SUI` : undefined });
      slotSfx.smallWin();
      e.lines.forEach((_, k) => setTimeout(() => slotSfx.lineWin(k), 120 + k * 90));
      units += lineUnits;
      await win.to((units * betMist) / 10 / MIST, 700);
      await tl.sleep(700);
    }
    return units;
  };

  const spin = async (buy = false) => {
    if (spinning || (!ctx.connected && !ctx.demo)) return;
    const betMist = Math.round(bet * MIST);
    // autoplay does not go through the disabled button
    if (missingFunds(ctx, 'star_atlas', buy ? buyPriceMist(betMist) : betMist)) { setAuto(0); return; }
    setErr(''); setShow(null); setCycle(null); setExpand(null); setLast(null); win.set(0); tl.reset();
    setSpinning(true);
    if (buy) setAuto(0);
    slotSfx.spinStart(); reels.current!.spin();
    const t0 = performance.now();
    let ev;
    try {
      const r = ctx.demo
        ? await new Promise<{ digest: string; bcs: Uint8Array }>((res) => setTimeout(() => res({ digest: 'demo', bcs: buy ? demoAtlasBuy(betMist) : demoAtlas(betMist, ctx.demo === 'fs') }), 900))
        : buy
          ? await ctx.run('star_atlas::buy_bonus', BigInt(buyPriceMist(betMist)), 'star_atlas::AtlasSpin', BigInt(betMist))
          : await ctx.run('star_atlas::spin', BigInt(betMist), 'star_atlas::AtlasSpin');
      const p = AtlasBcs.parse(r.bcs);
      ev = { digest: r.digest, bet: Number(p.bet), stops: p.stops.map(Number), special: Number(p.special), free: p.free_stops.map(Number), units: Number(p.units), payout: Number(p.payout), capped: p.capped };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(/reject|cancel/i.test(msg) ? 'Подпись отменена.' : /insufficient|balance|gas/i.test(msg) ? 'Недостаточно SUI на ставку и комиссию. Нажмите «Получить SUI» вверху.' : msg);
      await reels.current!.stop(INITIAL, [0, 60, 120, 180, 240]); slotSfx.spinEnd();
      setSpinning(false); setAuto(0);
      return;
    }
    // A bought bonus has no base spin (empty stops); its event `bet` is the price paid.
    const bought = ev.stops.length === 0;
    const baseMist = bought ? betMist : ev.bet;
    const freeCount = bought ? BUY_FREE_SPINS : FREE_SPINS;
    let e0: SpinEval | null = null;
    let units = 0;
    const minSpin = turbo ? 250 : 650;
    const el = performance.now() - t0;
    if (el < minSpin) await tl.sleep(minSpin - el);
    // a bought bonus lands on a show-only screen with three atlases (it pays nothing)
    const shown = bought ? triggerScreen() : ev.stops;
    await stopReels(shown, false);
    const eShown = evalSpin(shown);
    if (!bought) { e0 = eShown; units = await presentWins(e0, baseMist, 0); }

    if (ev.special !== 255) {
      // trigger: atlases pulse, intro, the atlas picks the expanding symbol
      setShow({ cells: new Set(eShown.bookCells.map(([r, i]) => key(r, i))), lines: [], dim: true, label: `${eShown.books} × Атлас: бесплатные вращения` });
      slotSfx.trigger();
      await tl.sleep(1800);
      setShow(null);
      tl.reset(); // a tap hurries only the current step, not the whole bonus
      setOverlay({ kind: 'fs-intro', count: freeCount });
      await tl.sleep(2000);
      // the atlas opens and its pages turn, slowing down, until the chosen symbol
      const FLIPS = 14;
      const pool = bought ? BUY_SPECIALS : [0, 1, 2, 3, 4, 5, 6, 7, 8];
      const symAt = (k: number) => (k === FLIPS ? ev.special : pool[(k * 4 + ev.special + 1) % pool.length]);
      const speed = () => (tl.hurried() ? 0.12 : turbo ? 0.5 : 1);
      setOverlay({ kind: 'pick', sym: symAt(0), prev: symAt(0), k: 0, flip: 900 * speed(), done: false });
      slotSfx.page();
      await tl.sleep(1000);
      for (let k = 1; k <= FLIPS; k++) {
        const ms = 120 + k * k * 4;
        setOverlay({ kind: 'pick', sym: symAt(k), prev: symAt(k - 1), k, flip: Math.max(60, ms * speed()), done: false });
        slotSfx.page();
        await tl.sleep(ms + 40);
      }
      setOverlay({ kind: 'pick', sym: ev.special, prev: ev.special, k: FLIPS + 1, flip: 0, done: true });
      slotSfx.chosen();
      await tl.sleep(1900);
      setOverlay(null);

      const stopsList: number[][] = [];
      for (let k = 0; k < ev.free.length; k += 5) stopsList.push(ev.free.slice(k, k + 5));
      const sched = freeSchedule(stopsList, ev.special, freeCount);
      let shownTotal = freeCount;
      for (let k = 0; k < sched.length; k++) {
        const s = sched[k];
        setFs({ i: k + 1, total: shownTotal, special: ev.special });
        setShow(null); setExpand(null);
        tl.reset(); // every free spin runs at the normal speed, as a base spin does
        slotSfx.spinStart();
        reels.current!.spin();
        await tl.sleep(turbo ? 250 : 650);
        await stopReels(s.stops, false);
        const base = { ...s.e, expand: null, units: s.e.units - (s.e.expand?.pay ?? 0) };
        units = await presentWins(base, baseMist, units);
        if (s.e.expand) {
          setShow(null);
          const n = s.e.expand.reels.length;
          // 4 and 5 expanded reels get their own sound and celebration
          if (n >= 5) slotSfx.expand5(); else if (n === 4) slotSfx.expand4(); else slotSfx.expand();
          setExpand({ sym: ev.special, reels: s.e.expand.reels });
          if (n >= 4) {
            await tl.sleep(450);
            setHype({ n, sym: ev.special });
            if (n >= 5) confetti(0.5, 0.35, 220);
            await tl.sleep(n >= 5 ? 2600 : 1500);
            setHype(null);
          }
          await tl.sleep(900);
          setShow({ cells: new Set(), lines: [...LINES.keys()], dim: false,
            label: `${s.e.expand.reels.length} × ${SYM_NAME[ev.special]} на всех линиях: ${fmtSui((s.e.expand.pay * baseMist) / 10 / MIST, 4)} SUI` });
          slotSfx.smallWin();
          units += s.e.expand.pay;
          await win.to((units * baseMist) / 10 / MIST, 900);
          await tl.sleep(1000);
          setExpand(null);
        }
        if (s.retrigger) {
          shownTotal = s.total;
          setFs({ i: k + 1, total: shownTotal, special: ev.special });
          setOverlay({ kind: 'retrigger' });
          slotSfx.retrigger();
          await tl.sleep(1600);
          setOverlay(null);
        }
      }
      setShow(null);
      setOverlay({ kind: 'summary', amount: ev.payout / MIST, spins: sched.length });
      slotSfx.summary();
      await tl.sleep(2600);
      setOverlay(null);
      setFs(null);
      reels.current!.set(shown);
    }

    win.set(ev.payout / MIST);
    const x = ev.payout / baseMist;
    if (bought ? ev.payout >= 2 * ev.bet : x >= 15) {
      await new Promise<void>((res) => { bigDone.current = res; setBig({ amount: ev.payout / MIST, x }); });
    }
    setLast({ digest: ev.digest, payout: ev.payout, bet: ev.bet, capped: ev.capped });
    if (e0 && ev.special === 255) setCycle({ e: e0, bet: baseMist / MIST });
    setSpinning(false);
    ctx.after(ev.digest);
    if (autoRef.current > 0) setAuto((a) => a - 1);
  };

  // autoplay: start the next spin once the previous one is fully shown
  useEffect(() => {
    if (auto > 0 && !spinning) { const t = setTimeout(() => { if (autoRef.current > 0) spin(); }, 500); return () => clearTimeout(t); }
  }, [auto, spinning]); // eslint-disable-line react-hooks/exhaustive-deps

  const needSui = missingFunds(ctx, 'star_atlas', Math.round(bet * MIST));
  const canSpin = (ctx.connected || !!ctx.demo) && !spinning && !needSui && !ctx.paused && bet <= maxBet + 1e-9 && bet >= 0.01;
  const lineWin = (sym: number, n: number) => (PAY[sym][n] * bet) / 10;
  const price = bet * BUY_PRICE_X;
  // contract: 10% of the bank must cover 10x the price
  const buyBankOk = ctx.bankMist === null || ctx.bankMist / 10 >= BUY_MIN_CAP_X * price * MIST || !!ctx.demo;
  const buyNeedSui = missingFunds(ctx, 'star_atlas', buyPriceMist(Math.round(bet * MIST)));
  const canBuy = canSpin && buyBankOk && !buyNeedSui && bet <= MAX_BET + 1e-9;
  const bankForBuy = (BUY_MIN_CAP_X * price * 10);

  return (
    <div className="slot atlas">
      <div className="slot-stage" onClick={() => spinning && tl.skip()}>
        <div className="atlas-sky" />
        <div className="slot-head">
          <span className="slot-logo"><i />Звёздный атлас<i /></span>
          {fs ? (
            <span className="slot-fs">Бесплатные вращения <b>{fs.i}</b> из <b>{fs.total}</b>
              <img src={SYM_IMG[fs.special]} alt={SYM_NAME[fs.special]} /></span>
          ) : last && !spinning ? (
            <a className={`slot-verify ${last.payout > 0 ? 'win' : ''}`} href={last.digest === 'demo' ? undefined : `${ctx.explorer}/tx/${last.digest}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              {last.payout > 0 ? `+${fmtSui(last.payout / MIST, 4)} SUI` : `−${fmtSui(last.bet / MIST, 3)} SUI`}{last.digest === 'demo' ? ' · демо' : ' · проверить ↗'}
            </a>
          ) : <span className="slot-sub">10 линий · Атлас заменяет любой символ</span>}
        </div>
        <div className="atlas-cab">
        <LineTabs side={0} lit={show?.lines ?? []} />
        <div className={`reel-frame ${hype ? `hype${hype.n}` : ''}`}>
          <Reels ref={reels} strips={STRIPS} img={SYM_IMG} initial={INITIAL} tension={tension} />
          <div className={`win-layer ${show?.dim ? 'dim' : ''}`}>
            {Array.from({ length: 15 }, (_, k) => {
              const r = k % 5, i = Math.floor(k / 5);
              const on = show?.cells.has(key(r, i));
              return <div key={k} className={`wl-cell ${on ? 'on' : ''}`} style={{ gridColumn: r + 1, gridRow: i + 1 }} />;
            })}
            {show && (
              <svg className="paylines" viewBox="0 0 500 300" preserveAspectRatio="none">
                {show.lines.map((li) => (
                  <polyline key={li} points={LINES[li].map((row, r) => `${r * 100 + 50},${row * 100 + 50}`).join(' ')}
                    stroke={LINE_COLORS[li]} />
                ))}
              </svg>
            )}
            {expand && expand.reels.map((r) => (
              <div key={r} className="expand" style={{ gridColumn: r + 1 }}>
                {[0, 1, 2].map((i) => <img key={i} src={SYM_IMG[expand.sym]} alt="" style={{ animationDelay: `${i * 90}ms` }} />)}
              </div>
            ))}
          </div>
          {show?.label && <div className="win-label">{show.label}</div>}
          {hype && (
            <div className={`hype-banner h${hype.n}`}>
              <b>{hype.n} × {SYM_NAME[hype.sym]}</b>
              <span>{hype.n >= 5 ? 'Все барабаны!' : 'Отлично!'}</span>
            </div>
          )}
        </div>
        <LineTabs side={4} lit={show?.lines ?? []} />
        </div>

        {overlay?.kind === 'fs-intro' && (
          <div className="slot-ov">
            <img className="ov-book" src={SYM_IMG[BOOK]} alt="" />
            <h3>{overlay.count} бесплатных вращений</h3>
            <p>Атлас выбирает особый символ. Он раскроется на весь барабан и заплатит по всем линиям.</p>
          </div>
        )}
        {overlay?.kind === 'pick' && (
          <div className="slot-ov">
            <div className={`atlas-book ${overlay.done ? 'done' : ''}`} style={{ ['--flip' as string]: `${overlay.flip}ms` }}>
              <div className="ab-page ab-left"><span className="ab-stars" /></div>
              <div className="ab-page ab-right"><img src={SYM_IMG[overlay.sym]} alt={SYM_NAME[overlay.sym]} /></div>
              {overlay.k > 0 && !overlay.done && (
                <div className="ab-flip" key={overlay.k}>
                  <div className="ab-face ab-front"><img src={SYM_IMG[overlay.prev]} alt="" /></div>
                  <div className="ab-face ab-back"><span className="ab-stars" /></div>
                </div>
              )}
              {overlay.k === 0 && (
                <div className="ab-cover">
                  <div className="ab-face ab-front"><img src={SYM_IMG[BOOK]} alt="" /></div>
                  <div className="ab-face ab-back"><span className="ab-stars" /></div>
                </div>
              )}
            </div>
            <h3>{overlay.done ? `Особый символ: ${SYM_NAME[overlay.sym]}` : 'Атлас листает страницы…'}</h3>
          </div>
        )}
        {overlay?.kind === 'retrigger' && <div className="slot-ov"><h3 className="glow">+10 бесплатных вращений</h3></div>}
        {overlay?.kind === 'summary' && (
          <div className="slot-ov">
            <p>Бесплатные вращения: {overlay.spins}</p>
            <h3 className="glow">{fmtSui(overlay.amount, 4)} SUI</h3>
          </div>
        )}
        {buyAsk && (
          <div className="slot-ov ask" onClick={(e) => e.stopPropagation()}>
            <img className="ov-book" src={SYM_IMG[BOOK]} alt="" />
            <h3>Купить {BUY_FREE_SPINS} бесплатных вращений за {fmtSui(price, 3)} SUI?</h3>
            <p>Ставка {fmtSui(bet, 3)} SUI, цена {BUY_PRICE_X}× ставки. Средняя отдача {fmtSui(BUY_RTP, 1)}%, в обычной игре {fmtSui(RTP, 1)}%.</p>
            <div className="ask-btns">
              <button className="ghost" onClick={() => setBuyAsk(false)}>Отмена</button>
              <button className="primary" onClick={() => { setBuyAsk(false); spin(true); }}>Купить</button>
            </div>
          </div>
        )}
        {big && <BigWin amount={big.amount} x={big.x} onClose={() => { setBig(null); bigDone.current?.(); }} />}
      </div>

      <SlotBar bet={bet} setBet={setBet} maxBet={maxBet} win={win.val} winNote={last?.capped ? 'лимит' : undefined}
        canSpin={canSpin} spinning={spinning} onSpin={() => (spinning ? tl.skip() : spin())} turbo={turbo} setTurbo={setTurbo}
        auto={auto} setAuto={setAuto} onInfo={() => setInfo(true)} connected={ctx.connected || !!ctx.demo} connect={ctx.connect} />
      {(ctx.connected || !!ctx.demo) && (
        <div className="slot-buy">
          <button className="sb-buy" disabled={!canBuy} onClick={() => setBuyAsk(true)}>
            Купить бонус <b>{fmtSui(price, 3)} SUI</b>
          </button>
          <span className="hint">{buyBankOk && !needSui && buyNeedSui && !spinning ? lowFundsText(buyNeedSui) : buyBankOk ? `${BUY_FREE_SPINS} бесплатных вращений сразу, цена ${BUY_PRICE_X}× ставки, RTP ${fmtSui(BUY_RTP, 1)}%` : `Покупка откроется, когда банк казино вырастет до ${fmtSui(Math.ceil(bankForBuy), 0)} SUI. Уменьшите ставку.`}</span>
        </div>
      )}
      {err && <p className="err-text slot-err">{err}</p>}
      {!err && !spinning && ctx.connected && needSui > 0 && <p className="hint slot-err">{lowFundsText(needSui)}</p>}
      {maxBet < 0.01 && <p className="hint slot-err">Банк казино сейчас слишком мал для этого слота.</p>}

      {info && (
        <div className="paytable" onClick={() => setInfo(false)}>
          <div className="pt-card" onClick={(e) => e.stopPropagation()}>
            <div className="pt-head"><h3>Звёздный атлас: выплаты при ставке {fmtSui(bet, 3)} SUI</h3><button onClick={() => setInfo(false)} aria-label="Закрыть">×</button></div>
            <div className="pt-grid">
              {[8, 7, 6, 5, 4, 3, 2, 1, 0].map((s) => (
                <div key={s} className="pt-row">
                  <img src={SYM_IMG[s]} alt={SYM_NAME[s]} />
                  <div>{[5, 4, 3, 2].filter((n) => PAY[s][n] > 0).map((n) => <span key={n}>{n}× <b>{fmtSui(lineWin(s, n), 4)}</b></span>)}</div>
                </div>
              ))}
              <div className="pt-row wide">
                <img src={SYM_IMG[BOOK]} alt="Атлас" />
                <div>
                  <p>Атлас заменяет любой символ и платит где угодно на экране: {[5, 4, 3].map((n) => <span key={n}>{n}× <b>{fmtSui((SCATTER[n] * bet) / 10, 4)}</b></span>)}</p>
                  <p>3 и больше Атласов дают 10 бесплатных вращений. Перед ними выбирается особый символ: в бесплатных вращениях он раскрывается на весь барабан и платит по всем 10 линиям, даже если барабаны не рядом. 3 Атласа во время бесплатных вращений добавляют ещё 10 (до 50 за раунд).</p>
                </div>
              </div>
            </div>
            <svg className="pt-lines" viewBox="0 0 520 60">
              {LINES.map((ln, li) => (
                <g key={li} transform={`translate(${(li % 10) * 52 + 2} 4)`}>
                  <rect width="46" height="28" rx="3" fill="#0E1628" stroke="#243252" />
                  <polyline points={ln.map((row, r) => `${r * 9 + 5},${row * 9 + 5}`).join(' ')} fill="none" stroke={LINE_COLORS[li]} strokeWidth="2.5" />
                  <text x="23" y="48" textAnchor="middle" fontSize="11" fill="#8C9BB7">{li + 1}</text>
                </g>
              ))}
            </svg>
            <p className="pt-foot">Выплаты на линии идут слева направо. Теоретический возврат игроку (RTP) {RTP}%, рассчитан полным перебором всех положений барабанов. Максимальный выигрыш за раунд {MAX_WIN_X}× ставки, но не больше 10% банка казино. Ставка ограничена 1/10 000 банка, поэтому даже при небольшом банке этот лимит снижает возврат не ниже 95,9%. Весь раунд, включая бесплатные вращения, решается одной транзакцией со случайным числом Sui.</p>
            <p className="pt-foot">Покупка бонуса: {BUY_FREE_SPINS} бесплатных вращений сразу за {BUY_PRICE_X}× ставки. Особый символ выбирается без туза и совы, 3 Атласа добавляют 10 вращений, как обычно. Средний купленный бонус приносит 92,9× ставки, отдача покупки {fmtSui(BUY_RTP, 1)}%, ниже, чем в обычной игре. Покупка доступна, когда 10% банка не меньше 10 цен покупки. Пока банк небольшой, лимит выигрыша за раунд снижает отдачу покупки, но не ниже {fmtSui(BUY_RTP_MIN, 1)}%.</p>
          </div>
        </div>
      )}
    </div>
  );
}
