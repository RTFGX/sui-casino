import { useEffect, useRef, useState } from 'react';
import { Reels, type ReelsHandle } from './Reels';
import { LINES, MAX_BET, MAX_WIN_X, PAY, PrismBcs, RTP, STRIPS, WILD, demoPrism, playPrism, type PEval } from './prismMath';
import { PRISM_IMG, PRISM_LINE_COLORS, PRISM_NAME } from './prismArt';
import { slotSfx } from './slotSound';
import { BigWin, MIST, SlotBar, fmtSui, lowFundsText, missingFunds, slotMaxBet, useCountUp, useTimeline, type SlotCtx } from './slotKit';

type Show = { cells: Set<string>; lines: number[]; label?: string } | null;
const key = (r: number, i: number) => `${r}:${i}`;
const INITIAL = [4, 30, 61, 12, 20];

export function PrismSlot({ ctx }: { ctx: SlotCtx }) {
  const reels = useRef<ReelsHandle>(null);
  const [bet, setBet] = useState(0.01);
  const [spinning, setSpinning] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [auto, setAuto] = useState(0);
  const [show, setShow] = useState<Show>(null);
  const [wilds, setWilds] = useState(0); // expanded wild reels (bit mask)
  const [toast, setToast] = useState('');
  const [big, setBig] = useState<{ amount: number; x: number } | null>(null);
  const [info, setInfo] = useState(false);
  const [err, setErr] = useState('');
  const [last, setLast] = useState<{ digest: string; payout: number; bet: number; capped: boolean } | null>(null);
  const [cycle, setCycle] = useState<{ e: PEval; bet: number } | null>(null);
  const win = useCountUp();
  const tl = useTimeline(turbo);
  const autoRef = useRef(0);
  useEffect(() => { autoRef.current = auto; }, [auto]);
  const bigDone = useRef<(() => void) | null>(null);

  const maxBet = slotMaxBet(ctx, MAX_BET);
  const effBet = bet > maxBet && maxBet >= 0.01 ? Math.floor(maxBet * 100) / 100 : bet;

  const lineLabel = (l: PEval['lines'][number], b: number) =>
    `Линия ${l.line + 1} ${l.dir === 'l' ? '→' : '←'} ${l.count} × ${PRISM_NAME[l.sym]} = ${fmtSui((l.pay * b) / 10, 4)} SUI`;

  useEffect(() => {
    if (!cycle || spinning || !cycle.e.lines.length) return;
    const items = [...cycle.e.lines];
    let k = 0;
    const one = () => { const l = items[k++ % items.length]; setShow({ cells: new Set(l.cells.map(([r, i]) => key(r, i))), lines: [l.line], label: lineLabel(l, cycle.bet) }); };
    const t0 = setTimeout(one, 1600); const t = setInterval(one, 1600);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [cycle, spinning]); // eslint-disable-line react-hooks/exhaustive-deps

  const spin = async () => {
    if (spinning || (!ctx.connected && !ctx.demo)) return;
    const betMist = Math.round(effBet * MIST);
    // autoplay does not go through the disabled button
    if (missingFunds(ctx, 'prism', betMist)) { setAuto(0); return; }
    setErr(''); setShow(null); setCycle(null); setLast(null); setWilds(0); win.set(0); tl.reset();
    setSpinning(true);
    slotSfx.spinStart();
    reels.current!.spin();
    const t0 = performance.now();
    let ev;
    try {
      const r = ctx.demo
        ? await new Promise<{ digest: string; bcs: Uint8Array }>((res) => setTimeout(() => res({ digest: 'demo', bcs: demoPrism(betMist, ctx.demo === 'fs') }), 900))
        : await ctx.run('prism::spin', BigInt(betMist), 'prism::PrismSpin');
      const p = PrismBcs.parse(r.bcs);
      ev = { digest: r.digest, bet: Number(p.bet), stops: p.stops.map(Number), respins: p.respins.map(Number), payout: Number(p.payout), capped: p.capped };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(/reject|cancel/i.test(msg) ? 'Подпись отменена.' : /insufficient|balance|gas/i.test(msg) ? 'Недостаточно SUI на ставку и комиссию. Нажмите «Получить SUI» вверху.' : msg);
      await reels.current!.stop(INITIAL, [0, 60, 120, 180, 240]);
      slotSfx.spinEnd(); setSpinning(false); setAuto(0);
      return;
    }
    const minSpin = turbo ? 250 : 650;
    const el = performance.now() - t0;
    if (el < minSpin) await tl.sleep(minSpin - el);

    const steps = playPrism(ev.stops, ev.respins);
    let units = 0;
    let lastE: PEval | null = null;
    for (let k = 0; k < steps.length; k++) {
      const s = steps[k];
      const moving = [0, 1, 2, 3, 4].map((r) => !((s.held >> r) & 1));
      if (k > 0) {
        setShow(null);
        tl.reset(); // a tap hurries only the current step
        setToast(`Повторное вращение ${k}`);
        slotSfx.retrigger();
        await tl.sleep(700);
        setToast('');
        slotSfx.spinStart();
        reels.current!.spin(50, moving);
        await tl.sleep(turbo ? 300 : 600);
      }
      let order = 0;
      const delays = moving.map((m) => (m ? (tl.hurried() ? 0 : (order++) * (turbo ? 110 : 190)) : 0));
      await reels.current!.stop(s.stops, delays, (r) => {
        slotSfx.reelStop(r);
        if (s.e.grid[r].includes(WILD) && !((s.held >> r) & 1)) slotSfx.special(r);
      }, moving);
      slotSfx.spinEnd();
      if (s.e.newWild) {
        slotSfx.expand();
        setWilds(s.e.wild);
        await tl.sleep(950);
      }
      if (s.e.lines.length) {
        const cells = new Set<string>();
        s.e.lines.forEach((l) => l.cells.forEach(([r, i]) => cells.add(key(r, i))));
        setShow({ cells, lines: [...new Set(s.e.lines.map((l) => l.line))], label: s.e.lines.length === 1 ? lineLabel(s.e.lines[0], ev.bet / MIST) : undefined });
        slotSfx.smallWin();
        s.e.lines.forEach((_, j) => setTimeout(() => slotSfx.lineWin(j), 120 + j * 80));
        units += s.e.units;
        await win.to((units * ev.bet) / 10 / MIST, 700);
        await tl.sleep(steps.length > 1 ? 900 : 300);
      }
      lastE = s.e;
    }
    win.set(ev.payout / MIST);
    const x = ev.payout / ev.bet;
    if (x >= 15) await new Promise<void>((res) => { bigDone.current = res; setBig({ amount: ev.payout / MIST, x }); });
    setLast({ digest: ev.digest, payout: ev.payout, bet: ev.bet, capped: ev.capped });
    if (lastE) setCycle({ e: lastE, bet: ev.bet / MIST });
    setSpinning(false);
    if (!ctx.demo) ctx.after(ev.digest);
    if (autoRef.current > 0) setAuto((a) => a - 1);
  };

  useEffect(() => {
    if (auto > 0 && !spinning) { const t = setTimeout(() => { if (autoRef.current > 0) spin(); }, 500); return () => clearTimeout(t); }
  }, [auto, spinning]); // eslint-disable-line react-hooks/exhaustive-deps

  const needSui = missingFunds(ctx, 'prism', Math.round(effBet * MIST));
  const canSpin = (ctx.connected || !!ctx.demo) && !spinning && !needSui && !ctx.paused && effBet <= maxBet + 1e-9 && effBet >= 0.01;

  return (
    <div className="slot prism">
      <div className="slot-stage" onClick={() => spinning && tl.skip()}>
        <div className="prism-bg" />
        <div className="slot-head">
          <span className="slot-logo prism-logo">Призма</span>
          {last && !spinning ? (
            <a className={`slot-verify ${last.payout > 0 ? 'win' : ''}`} href={last.digest === 'demo' ? undefined : `${ctx.explorer}/tx/${last.digest}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
              {last.payout > 0 ? `+${fmtSui(last.payout / MIST, 4)} SUI` : `−${fmtSui(last.bet / MIST, 3)} SUI`}{last.digest === 'demo' ? ' · демо' : ' · проверить ↗'}
            </a>
          ) : <span className="slot-sub">10 линий в обе стороны · Призма раскрывается и даёт повтор</span>}
        </div>
        <div className="reel-frame prism-frame">
          <Reels ref={reels} strips={STRIPS} img={PRISM_IMG} initial={INITIAL} />
          <div className={`win-layer ${show ? 'dim' : ''}`}>
            {Array.from({ length: 15 }, (_, k) => {
              const r = k % 5, i = Math.floor(k / 5);
              const held = (wilds >> r) & 1;
              return <div key={k} className={`wl-cell ${show?.cells.has(key(r, i)) || (held && show) ? 'on' : ''} ${held ? 'under-wild' : ''}`} style={{ gridColumn: r + 1, gridRow: i + 1 }} />;
            })}
            {[1, 2, 3].filter((r) => (wilds >> r) & 1).map((r) => (
              <div key={r} className="wild-reel" style={{ gridColumn: r + 1 }}>
                <div className="wr-rays" />
                <img src={PRISM_IMG[WILD]} alt="Призма" />
                <span>ПРИЗМА</span>
              </div>
            ))}
            {show && (
              <svg className="paylines" viewBox="0 0 500 300" preserveAspectRatio="none">
                {show.lines.map((li) => <polyline key={li} points={LINES[li].map((row, r) => `${r * 100 + 50},${row * 100 + 50}`).join(' ')} stroke={PRISM_LINE_COLORS[li]} />)}
              </svg>
            )}
          </div>
          {show?.label && <div className="win-label">{show.label}</div>}
          {toast && <div className="slot-toast">{toast}</div>}
        </div>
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
            <div className="pt-head"><h3>Призма: выплаты при ставке {fmtSui(effBet, 3)} SUI</h3><button onClick={() => setInfo(false)} aria-label="Закрыть">×</button></div>
            <div className="pt-grid">
              {[6, 5, 4, 3, 2, 1, 0].map((s) => (
                <div key={s} className="pt-row">
                  <img src={PRISM_IMG[s]} alt={PRISM_NAME[s]} />
                  <div>{[5, 4, 3].map((n) => <span key={n}>{n}× <b>{fmtSui((PAY[s][n] * effBet) / 10, 4)}</b></span>)}</div>
                </div>
              ))}
              <div className="pt-row wide">
                <img src={PRISM_IMG[WILD]} alt="Призма" />
                <div>
                  <p>Призма выпадает только на барабанах 2, 3 и 4. Она раскрывается на весь барабан, заменяет любой символ и остаётся на месте, а остальные барабаны крутятся ещё раз бесплатно. Новая Призма во время повтора тоже раскрывается и даёт ещё одно вращение, всего до трёх.</p>
                  <p>Линии платят в обе стороны: слева направо и справа налево. Пять одинаковых на линии платятся один раз.</p>
                </div>
              </div>
            </div>
            <svg className="pt-lines" viewBox="0 0 520 60">
              {LINES.map((ln, li) => (
                <g key={li} transform={`translate(${li * 52 + 2} 4)`}>
                  <rect width="46" height="28" rx="3" fill="#0E1628" stroke="#243252" />
                  <polyline points={ln.map((row, r) => `${r * 9 + 5},${row * 9 + 5}`).join(' ')} fill="none" stroke={PRISM_LINE_COLORS[li]} strokeWidth="2.5" />
                  <text x="23" y="48" textAnchor="middle" fontSize="11" fill="#8C9BB7">{li + 1}</text>
                </g>
              ))}
            </svg>
            <p className="pt-foot">Теоретический возврат игроку (RTP) {RTP}%, рассчитан полным перебором всех положений барабанов и всех повторов. Максимальный выигрыш за раунд {MAX_WIN_X}× ставки, но не больше 10% банка казино. Весь раунд вместе с повторами решается одной транзакцией со случайным числом Sui.</p>
          </div>
        </div>
      )}
    </div>
  );
}
