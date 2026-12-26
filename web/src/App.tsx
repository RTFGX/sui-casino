import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import { ConnectButton } from '@mysten/dapp-kit-react/ui';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { EXPLORER, HOUSE, LATEST, MIN_BET, MIST, PACKAGE } from './config';
import { requestTestSui } from './faucet';
import { BetBcs, loadFeed, type FeedItem } from './feed';
import { CoinStage } from './games/Coin';
import { DiceStage } from './games/Dice';
import { CrashStage } from './games/Crash';
import type { Outcome, Phase } from './games/types';
import { isMuted, setMuted, sfx } from './sound';
import { confetti } from './fx';
import { AtlasSlot } from './slots/AtlasSlot';
import { PrismSlot } from './slots/PrismSlot';
import { PRISM_IMG } from './slots/prismArt';
import { OracleSlot } from './slots/OracleSlot';
import { ORACLE_IMG } from './slots/oracleArt';
import { SYM_IMG as ATLAS_IMG } from './slots/atlasArt';
import { lowFundsText, slotGasMist, type SlotCtx } from './slots/slotKit';
import './slots/slots.css';
import { Partners } from './Partners';
import { addBind, readReferrer, readPaused, storedRef } from './referral';

type Game = 'coin' | 'dice' | 'crash' | 'atlas' | 'prism' | 'oracle';
const SLOTS: Game[] = ['atlas', 'prism', 'oracle'];
const GAMES: { id: Game; name: string; tag: string }[] = [
  { id: 'coin', name: 'Монетка', tag: 'x1.96 · шанс 50%' },
  { id: 'dice', name: 'Кости', tag: 'до x98' },
  { id: 'crash', name: 'Краш', tag: 'до x100' },
  { id: 'atlas', name: 'Звёздный атлас', tag: 'слот · до 5000×' },
  { id: 'prism', name: 'Призма', tag: 'слот · повторы' },
  { id: 'oracle', name: 'Небесный оракул', tag: 'слот · множители' },
];
type View = 'lobby' | 'game' | 'partners';
const ALL: Game[] = ['coin', 'dice', 'crash', 'atlas', 'prism', 'oracle'];
const viewOf = (h: string): View => { const k = h.slice(1); return k === 'partners' ? 'partners' : (ALL as string[]).includes(k) ? 'game' : 'lobby'; };
const FEED_NAME: Record<number, string> = { 0: 'Монетка', 1: 'Кости', 2: 'Краш', 10: 'Звёздный атлас', 11: 'Призма', 12: 'Небесный оракул' };

const HouseBcs = bcs.struct('House', {
  id: bcs.Address, bank: bcs.u64(), max_bet: bcs.u64(), paused: bcs.bool(), bets: bcs.u64(), wagered: bcs.u64(), paid_out: bcs.u64(),
});

type HouseState = { bank: number; maxBet: number; paused: boolean; bets: number; wagered: number; paid: number };
type Bet = { game: number; bet: number; choice: number; result: number; won: boolean; payout: number; digest: string };

const sui = (mist: number) => mist / MIST;
const fmt = (v: number, d = 3) => v.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const resultText = (b: { game: number; result: number }) =>
  b.game >= 10 ? (b.result ? (b.game === 11 ? 'повторы' : 'бонус') : 'вращение') : b.game === 0 ? (b.result === 0 ? 'Орёл' : 'Решка') : b.game === 1 ? String(b.result) : `${(b.result / 100).toFixed(2)}×`;
const multText = (b: { bet: number; payout: number; won: boolean }) => (b.won ? `${(b.payout / b.bet).toFixed(2)}×` : '0.00×');

function GameArt({ id }: { id: Game }) {
  if (id === 'atlas') return <img className="slot-art" src={ATLAS_IMG[9]} alt="" />;
  if (id === 'prism') return <img className="slot-art" src={PRISM_IMG[7]} alt="" />;
  if (id === 'oracle') return <img className="slot-art" src={ORACLE_IMG[9]} alt="" />;
  if (id === 'coin')
    return (
      <svg viewBox="0 0 120 80" aria-hidden="true">
        <defs><radialGradient id="ac" cx="35%" cy="30%" r="80%"><stop offset="0" stopColor="#FFF1C1" /><stop offset=".5" stopColor="#F5C451" /><stop offset="1" stopColor="#9C6508" /></radialGradient></defs>
        <ellipse cx="60" cy="72" rx="26" ry="4" fill="#000" opacity=".35" />
        <circle cx="60" cy="38" r="28" fill="url(#ac)" stroke="#FFE7A0" strokeWidth="3" />
        <text x="60" y="49" textAnchor="middle" fontSize="30" fontWeight="800" fill="#7A4E05" fontFamily="Manrope, sans-serif">1</text>
      </svg>
    );
  if (id === 'dice')
    return (
      <svg viewBox="0 0 120 80" aria-hidden="true">
        <rect x="14" y="44" width="92" height="10" rx="5" fill="#EF4444" />
        <rect x="14" y="44" width="50" height="10" rx="5" fill="#22C55E" />
        <rect x="46" y="12" width="36" height="22" rx="6" fill="#fff" />
        <text x="64" y="28" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0B1220" fontFamily="Manrope, sans-serif">42</text>
        <circle cx="64" cy="49" r="8" fill="#fff" stroke="#3B82F6" strokeWidth="3" />
      </svg>
    );
  return (
    <svg viewBox="0 0 120 80" aria-hidden="true">
      <path d="M10 70 C 50 68, 80 55, 100 22" fill="none" stroke="#3B82F6" strokeWidth="4" strokeLinecap="round" />
      <g transform="translate(100 22) rotate(-58) scale(1.3)">
        <path d="M14 0C9-5 2-6-8-5l-3 5 3 5C2 6 9 5 14 0z" fill="#E5E7EB" />
        <path d="M-11-3l-8 3 8 3z" fill="#F97316" />
        <circle cx="4" cy="0" r="2.4" fill="#93C5FD" />
      </g>
    </svg>
  );
}

/** Gas budget of a classic bet; the wallet must hold it on top of the bet. */
const GAS = 10_000_000;

export default function App() {
  const account = useCurrentAccount();
  const client = useCurrentClient();
  const dAppKit = useDAppKit();

  const [house, setHouse] = useState<HouseState | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  // Cost of the round being shown: taken off the displayed balance at once, the payout is added when the round ends.
  const [stake, setStake] = useState<{ address: string; mist: number } | null>(null);
  const [game, setGame] = useState<Game>(() => {
    const h = location.hash.slice(1);
    return (ALL as string[]).includes(h) ? (h as Game) : 'atlas';
  });
  const [view, setView] = useState<View>(() => viewOf(location.hash));
  const [referrer, setReferrer] = useState<string | null | undefined>(undefined);
  const [amount, setAmount] = useState('0.1');
  const [side, setSide] = useState(0);
  const [target, setTarget] = useState(49);
  const [crashX, setCrashX] = useState('2.00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [pending, setPending] = useState<Bet | null>(null);
  const [last, setLast] = useState<Bet | null>(null);
  const [history, setHistory] = useState<Bet[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [feedTab, setFeedTab] = useState<'all' | 'mine'>('all');
  const [muted, setMutedState] = useState(isMuted());
  const [winPop, setWinPop] = useState<{ amount: number; mult: string; key: number } | null>(null);
  const [faucet, setFaucet] = useState<{ state: 'idle' | 'work' | 'ok' | 'err'; pct?: number; msg?: string }>({ state: 'idle' });

  const outcome: Outcome = pending ?? last;

  // The contract settles a round in one transaction, before its animation starts. While a round is
  // being shown, the balance (less the bet), bank and bet feed stay frozen, so none of them reveals the result early.
  const round = useRef<{ address: string; digest?: string } | null>(null);

  const loadHouse = useCallback(async () => {
    if (round.current) return;
    const [{ object }, paused] = await Promise.all([client.core.getObject({ objectId: HOUSE, include: { content: true } }), readPaused(client)]);
    const h = HouseBcs.parse(object.content!);
    setHouse({ bank: Number(h.bank), maxBet: Number(h.max_bet), paused, bets: Number(h.bets), wagered: Number(h.wagered), paid: Number(h.paid_out) });
  }, [client]);
  const loadBalance = useCallback(async () => {
    if (!account) return setBalance(null);
    if (round.current?.address === account.address) return;
    const { balance } = await client.core.getBalance({ owner: account.address });
    setBalance(Number(balance.balance));
    if (!round.current) setStake(null); // together with the new balance, so the display never jumps back up
  }, [client, account]);
  const refreshFeed = useCallback(() => { if (!round.current) loadFeed(client).then(setFeed).catch(() => {}); }, [client]);

  /** The round has been shown (or failed): refresh everything that was frozen. */
  const endRound = useCallback(() => {
    if (!round.current) return;
    round.current = null;
    loadHouse().catch(() => {}); loadBalance().catch(() => {}); refreshFeed();
  }, [loadHouse, loadBalance, refreshFeed]);
  // Leaving a game stops its animation, so nothing is left to wait for.
  useEffect(() => { endRound(); }, [view, game]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadHouse().catch(() => {}); const t = setInterval(() => loadHouse().catch(() => {}), 15000); return () => clearInterval(t); }, [loadHouse]);
  useEffect(() => { loadBalance().catch(() => {}); const t = setInterval(() => loadBalance().catch(() => {}), 10000); return () => clearInterval(t); }, [loadBalance]);
  useEffect(() => { refreshFeed(); const t = setInterval(refreshFeed, 8000); return () => clearInterval(t); }, [refreshFeed]);

  useEffect(() => {
    const on = () => {
      const v = viewOf(location.hash); setView(v);
      if (v === 'game') setGame(location.hash.slice(1) as Game);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  // affiliate: who referred this player (null = nobody yet)
  const loadReferrer = useCallback(async () => {
    if (!account) return setReferrer(undefined);
    setReferrer(await readReferrer(client, account.address));
  }, [client, account]);
  useEffect(() => { loadReferrer().catch(() => {}); }, [loadReferrer]);
  /** Adds the one-time referral binding in front of the first bet. */
  const withRef = (tx: Transaction) => {
    const r = storedRef();
    if (account && referrer === null && r && r !== account.address.toLowerCase()) { addBind(tx, r); return true; }
    return false;
  };

  const go = (to: Game | 'partners' | '') => {
    if (phase !== 'idle') return;
    sfx.click(); setLast(null); setError('');
    location.hash = to;
  };
  const pickGame = (g: Game) => go(g);

  const onDone = useCallback(() => {
    setPending((b) => {
      if (b) {
        setLast(b);
        setHistory((h) => [b, ...h].slice(0, 30));
        if (b.won) {
          const mult = b.payout / b.bet;
          (mult >= 3 ? sfx.bigWin : sfx.win)();
          confetti(0.5, 0.35, mult >= 3 ? 220 : 120);
          setWinPop({ amount: b.payout, mult: `${mult.toFixed(2)}×`, key: Date.now() });
        } else if (b.game !== 2) sfx.lose();
      }
      return null;
    });
    setPhase('idle');
    endRound();
  }, [endRound]);

  useEffect(() => { if (!winPop) return; const t = setTimeout(() => setWinPop(null), 2200); return () => clearTimeout(t); }, [winPop]);

  const crashTarget = Math.round(parseFloat(crashX.replace(',', '.')) * 100) || 0;
  const multiplier = game === 'coin' ? 1.96 : game === 'dice' ? 98 / target : crashTarget / 100;
  const chance = game === 'coin' ? 50 : game === 'dice' ? target : crashTarget ? 98 / (crashTarget / 100) : 0;
  const maxBet = useMemo(() => {
    if (!house || multiplier <= 1) return 0;
    return Math.min(house.maxBet, Math.floor(house.bank / 20 / (multiplier - 1)));
  }, [house, multiplier]);
  const amountNum = parseFloat(amount.replace(',', '.')) || 0;
  const crashOk = game !== 'crash' || (crashTarget >= 101 && crashTarget <= 10000);
  const valid = amountNum >= MIN_BET && amountNum * MIST <= maxBet && crashOk;
  const funded = balance === null || balance >= amountNum * MIST + GAS;

  const setAmt = (v: number) => { sfx.click(); setAmount(String(Math.max(MIN_BET, Math.floor(v * 1000) / 1000))); };

  async function play() {
    if (!account || !valid || !funded) return;
    const betMist = Math.round(amountNum * MIST);
    round.current = { address: account.address };
    setError(''); setBusy(true); setLast(null); setPhase('wait'); sfx.bet();
    try {
      const tx = new Transaction();
      // Fixed: an automatic estimate made on a losing simulation barely covers a win.
      tx.setGasBudget(GAS);
      const bound = withRef(tx);
      const coin = coinWithBalance({ balance: BigInt(betMist) });
      const args = [tx.object(HOUSE), tx.object.random(), coin];
      if (game === 'coin') tx.moveCall({ target: `${LATEST}::casino::coin_flip`, arguments: [...args, tx.pure.u8(side)] });
      if (game === 'dice') tx.moveCall({ target: `${LATEST}::casino::dice`, arguments: [...args, tx.pure.u8(target)] });
      if (game === 'crash') tx.moveCall({ target: `${LATEST}::casino::crash`, arguments: [...args, tx.pure.u64(crashTarget)] });
      const res = await dAppKit.signAndExecuteTransaction({ transaction: tx });
      if (res.FailedTransaction) throw new Error(res.FailedTransaction.status.error?.message || 'Транзакция не прошла');
      const digest = res.Transaction.digest;
      setStake({ address: account.address, mist: betMist });
      const full = await client.core.waitForTransaction({ digest, include: { events: true } });
      const ev = (full.Transaction?.events || []).find((e) => e.eventType.endsWith('::casino::BetSettled'));
      if (!ev) throw new Error('Нет результата в транзакции');
      const p = BetBcs.parse(ev.bcs);
      setPending({ game: p.game, bet: Number(p.bet), choice: Number(p.choice), result: Number(p.result), won: p.won, payout: Number(p.payout), digest });
      setPhase('reveal');
      if (bound) loadReferrer().catch(() => {});
    } catch (e) {
      setPhase('idle');
      endRound();
      const msg = e instanceof Error ? e.message : String(e);
      setError(/reject|cancel/i.test(msg) ? 'Подпись отменена.' : /insufficient|balance/i.test(msg) ? 'Недостаточно SUI. Нажмите «Получить SUI» вверху.' : msg);
    } finally {
      setBusy(false);
    }
  }

  async function getSui() {
    if (!account || faucet.state === 'work') return;
    sfx.click();
    setFaucet({ state: 'work', pct: 0 });
    try {
      const r = await requestTestSui(account.address, (d, exp) => setFaucet({ state: 'work', pct: Math.min(99, Math.round((100 * d) / exp)) }));
      setFaucet({ state: 'ok', msg: `+${r.amount / MIST} SUI` });
      sfx.win();
      setTimeout(() => loadBalance().catch(() => {}), 1500);
      setTimeout(() => setFaucet({ state: 'idle' }), 4000);
    } catch (e) {
      setFaucet({ state: 'err', msg: e instanceof Error ? e.message : String(e) });
    }
  }

  const slotCtx: SlotCtx = {
    connected: !!account,
    connect: <ConnectButton />,
    balanceMist: balance,
    bankMist: house?.bank ?? null,
    houseMaxBetMist: house?.maxBet ?? null,
    paused: !!house?.paused,
    explorer: EXPLORER,
    demo: (new URLSearchParams(location.search).get('demo') ?? null) === null ? '' : new URLSearchParams(location.search).get('demo') === 'fs' ? 'fs' : 'on',
    async run(fn, betMist, event, extraU64) {
      const cur: { address: string; digest?: string } = { address: account?.address ?? '' };
      round.current = cur;
      try {
        const tx = new Transaction();
        tx.setGasBudget(slotGasMist(fn));
        const bound = withRef(tx);
        tx.moveCall({ target: `${LATEST}::${fn}`, arguments: [tx.object(HOUSE), tx.object.random(), coinWithBalance({ balance: betMist }), ...(extraU64 !== undefined ? [tx.pure.u64(extraU64)] : [])] });
        const res = await dAppKit.signAndExecuteTransaction({ transaction: tx });
        if (res.FailedTransaction) throw new Error(res.FailedTransaction.status.error?.message || 'Транзакция не прошла');
        const digest = res.Transaction.digest;
        cur.digest = digest;
        if (round.current === cur) setStake({ address: cur.address, mist: Number(betMist) });
        const full = await client.core.waitForTransaction({ digest, include: { events: true } });
        const ev = (full.Transaction?.events || []).find((e) => e.eventType.endsWith(`::${event}`));
        if (!ev) throw new Error('Нет результата в транзакции');
        if (bound) loadReferrer().catch(() => {});
        return { digest, bcs: ev.bcs };
      } catch (e) {
        if (round.current === cur) endRound();
        throw e;
      }
    },
    // The digest check ignores a round that finishes after the player has already left it.
    after: (digest) => { if (round.current?.digest === digest) endRound(); },
  };
  const isSlot = SLOTS.includes(game);
  const shownBalance = balance === null ? null : balance - (stake && stake.address === account?.address ? stake.mist : 0);

  const recentRolls = history.filter((b) => b.game === 1).map((b) => ({ v: b.result, won: b.won }));
  const feedRows = (feedTab === 'mine' ? feed.filter((f) => f.player === account?.address) : feed).slice(0, 15);
  const canPlay = !!account && valid && funded && !busy && phase === 'idle' && !house?.paused;
  const idle = phase === 'idle';

  const meta = GAMES.find((g) => g.id === game)!;
  const tile = (g: (typeof GAMES)[number]) => (
    <button key={g.id} className={`tile t-${g.id}`} onClick={() => pickGame(g.id)} disabled={!idle}>
      <span className="tile-art"><GameArt id={g.id} /></span>
      <span className="tile-txt"><b>{g.name}</b><i>{g.tag}</i></span>
      <span className="tile-play">Играть</span>
    </button>
  );
  const navItem = (to: Game | 'partners' | '', label: string, icon: React.ReactNode, on: boolean) => (
    <a key={label} href={`#${to}`} className={`nav-item ${on ? 'on' : ''}`} onClick={(e) => { e.preventDefault(); go(to); }}>
      <span className="ni-ico">{icon}</span><span className="ni-txt">{label}</span>
    </a>
  );
  const ico = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
  const I_HOME = 'M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z';
  const I_SLOT = 'M4 5h16v14H4zM9 5v14M15 5v14';
  const I_DICE = 'M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM9 9h.01M15 15h.01M12 12h.01';
  const I_PART = 'M16 11a4 4 0 10-8 0M4 20c0-3 3.6-5 8-5s8 2 8 5M18 4l2 2-2 2M20 6h-5';

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); go(''); }}>
          <span className="mark">S</span>
          <span className="name">Sui<b>Casino</b></span>
          <span className="net">testnet</span>
        </a>
        <div className="top-right">
          {account && (
            <div className="wallet-pill">
              <span className="bal">{shownBalance === null ? '—' : fmt(sui(shownBalance), 3)}</span>
              <span className="cur">SUI</span>
              <button className="get" onClick={getSui} disabled={faucet.state === 'work'} title="Бесплатные тестовые SUI">
                {faucet.state === 'work' ? `${faucet.pct}%` : faucet.state === 'ok' ? faucet.msg : <><span className="long">Получить SUI</span><span className="shortl">+ SUI</span></>}
              </button>
            </div>
          )}
          <button className="icon-btn" aria-label={muted ? 'Включить звук' : 'Выключить звук'} onClick={() => { setMuted(!muted); setMutedState(!muted); }}>
            {muted ? (
              <svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M17 9l4 6M21 9l-4 6" /></svg>
            ) : (
              <svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" /></svg>
            )}
          </button>
          <ConnectButton />
        </div>
      </header>
      {faucet.state === 'err' && <div className="banner err">Кран: {faucet.msg}. <button onClick={getSui}>Ещё раз</button></div>}
      {faucet.state === 'work' && <div className="banner">Получаем тестовые SUI: браузер решает задачу крана, обычно 20–60 секунд. Можно играть дальше.</div>}
      {faucet.state === 'work' && <div className="banner">Получаем тестовые SUI: браузер решает задачу крана, обычно 20–60 секунд. Можно играть дальше.</div>}

      <div className="shell">
        <aside className="side" aria-label="Меню">
          {navItem('', 'Лобби', ico(I_HOME), view === 'lobby')}
          <div className="side-h">Слоты</div>
          {GAMES.filter((g) => SLOTS.includes(g.id)).map((g) => navItem(g.id, g.name, <img src={g.id === 'atlas' ? ATLAS_IMG[9] : g.id === 'prism' ? PRISM_IMG[7] : ORACLE_IMG[9]} alt="" />, view === 'game' && game === g.id))}
          <div className="side-h">Игры казино</div>
          {GAMES.filter((g) => !SLOTS.includes(g.id)).map((g) => navItem(g.id, g.name, ico(g.id === 'coin' ? 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v10' : g.id === 'dice' ? I_DICE : 'M4 19C10 18 15 13 19 5M15 5h4v4'), view === 'game' && game === g.id))}
          <div className="side-h">Заработать</div>
          {navItem('partners', 'Партнёрам', ico(I_PART), view === 'partners')}
        </aside>

        <main className="main">
          {view === 'lobby' && (
            <>
              <div className="promos">
                <div className="promo pr-main">
                  <div className="promo-txt">
                    <span className="p-kicker">Всё в блокчейне Sui</span>
                    <h1>Казино, которое нельзя подкрутить</h1>
                    <p>Каждая ставка — транзакция смарт-контракта, случайное число выдаёт сам блокчейн. Любой спин можно проверить.</p>
                    <button className="cta" onClick={() => pickGame('atlas')}>Играть в «Звёздный атлас»</button>
                  </div>
                  <img className="promo-art" src={ATLAS_IMG[9]} alt="" />
                </div>
                <div className="promo pr-aff">
                  <div className="promo-txt">
                    <span className="p-kicker">Партнёрская программа</span>
                    <h2>До 2% с каждой ставки ваших игроков</h2>
                    <p>Или доля с проигрыша, на ваш выбор. Выплаты прямо из контракта, пожизненно.</p>
                    <button className="cta ghost" onClick={() => go('partners')}>Получить ссылку</button>
                  </div>
                </div>
              </div>

              <div className="row-h"><h2>Слоты</h2><span>{GAMES.filter((g) => SLOTS.includes(g.id)).length} игры</span></div>
              <div className="tiles">{GAMES.filter((g) => SLOTS.includes(g.id)).map(tile)}</div>
              <div className="row-h"><h2>Игры казино</h2><span>преимущество казино 2%</span></div>
              <div className="tiles">{GAMES.filter((g) => !SLOTS.includes(g.id)).map(tile)}</div>
            </>
          )}

          {view === 'game' && (
            <>
              <div className="crumbs">
                <button className="back" onClick={() => go('')} disabled={!idle}>← Лобби</button>
                <h1>{meta.name}</h1><span className="crumb-tag">{meta.tag}</span>
              </div>
        {isSlot ? (
            <section className="table slot-table">
              {game === 'atlas' && <AtlasSlot ctx={slotCtx} />}
              {game === 'prism' && <PrismSlot ctx={slotCtx} />}
              {game === 'oracle' && <OracleSlot ctx={slotCtx} />}
            </section>
          ) : (
          <section className="table">
            <div className="stage-wrap">
              {game === 'coin' && <CoinStage phase={phase} outcome={outcome} side={side} onDone={onDone} />}
              {game === 'dice' && <DiceStage phase={phase} outcome={outcome} target={target} setTarget={setTarget} recent={recentRolls} onDone={onDone} />}
              {game === 'crash' && <CrashStage phase={phase} outcome={outcome} target={crashOk && crashTarget ? crashTarget : 200} onDone={onDone} />}
              {winPop && (
                <div className="win-pop" key={winPop.key}>
                  <span className="wp-mult">{winPop.mult}</span>
                  <span className="wp-amt">+{fmt(sui(winPop.amount), 4)} SUI</span>
                </div>
              )}
              {last && idle && (
                <a className={`verify ${last.won ? 'win' : 'lose'}`} href={`${EXPLORER}/tx/${last.digest}`} target="_blank" rel="noreferrer">
                  {last.won ? `Выигрыш +${fmt(sui(last.payout), 4)} SUI` : `Проигрыш −${fmt(sui(last.bet), 4)} SUI`} · проверить ↗
                </a>
              )}
            </div>
  
            <div className="controls">
              <div className="field">
                <div className="field-head"><label htmlFor="amt">Ставка</label><span>макс. {fmt(sui(maxBet), 3)} SUI</span></div>
                <div className="amount">
                  <input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!idle} />
                  <span className="suffix">SUI</span>
                  <button onClick={() => setAmt(amountNum / 2)} disabled={!idle}>½</button>
                  <button onClick={() => setAmt(amountNum * 2)} disabled={!idle}>2×</button>
                  <button onClick={() => setAmt(sui(Math.min(maxBet, balance === null ? maxBet : balance - GAS)))} disabled={!idle}>Макс</button>
                </div>
              </div>
  
              {game === 'coin' && (
                <div className="field">
                  <div className="field-head"><label>Сторона</label></div>
                  <div className="sides">
                    {['Орёл', 'Решка'].map((n, i) => (
                      <button key={n} className={side === i ? 'on' : ''} disabled={!idle} onClick={() => { sfx.click(); setSide(i); }}>
                        <span className={`dot ${i ? 't' : 'h'}`} />{n}
                      </button>
                    ))}
                  </div>
                </div>
              )}
  
              {game === 'crash' && (
                <div className="field">
                  <div className="field-head"><label htmlFor="cx">Забрать на</label><span>1.01× – 100×</span></div>
                  <div className="amount">
                    <input id="cx" inputMode="decimal" value={crashX} onChange={(e) => setCrashX(e.target.value)} disabled={!idle} />
                    <span className="suffix">×</span>
                  </div>
                  <div className="chips">
                    {[1.5, 2, 3, 5, 10].map((v) => (
                      <button key={v} disabled={!idle} onClick={() => { sfx.click(); setCrashX(v.toFixed(2)); }}>{v}×</button>
                    ))}
                  </div>
                </div>
              )}
  
              <div className="odds">
                <div><span>Шанс</span><b>{fmt(chance, 2)}%</b></div>
                <div><span>Множитель</span><b>{fmt(multiplier, 4)}×</b></div>
                <div><span>Выигрыш</span><b>{fmt(amountNum * multiplier, 4)}</b></div>
              </div>
  
              {account ? (
                <button className="play" disabled={!canPlay} onClick={play}>
                  {phase === 'wait' && <span className="spinner" />}
                  {phase === 'wait' ? 'Подтверждаем в блокчейне' : phase === 'reveal' ? 'Смотрим…' : 'Сделать ставку'}
                </button>
              ) : (
                <div className="connect-cta"><p>Подключите кошелёк, чтобы играть</p><ConnectButton /></div>
              )}
              {account && !valid && idle && <p className="hint">{!crashOk ? 'Множитель от 1.01 до 100.' : `Ставка от ${MIN_BET} до ${fmt(sui(maxBet), 3)} SUI.`}</p>}
              {account && valid && !funded && idle && !error && <p className="hint">{lowFundsText(amountNum + sui(GAS))}</p>}
              {error && <p className="err-text">{error}</p>}
            </div>
          </section>
          )}
            </>
          )}

          {view === 'partners' && <Partners referrer={referrer} onBalance={() => { loadBalance().catch(() => {}); loadHouse().catch(() => {}); }} />}

          {view !== 'partners' && (
            <>
        <section className="feed">
              <div className="feed-head">
                <h2>Ставки</h2>
                <div className="seg">
                  <button className={feedTab === 'all' ? 'on' : ''} onClick={() => setFeedTab('all')}>Все</button>
                  <button className={feedTab === 'mine' ? 'on' : ''} onClick={() => setFeedTab('mine')} disabled={!account}>Мои</button>
                </div>
                <span className="live"><i />в реальном времени</span>
              </div>
              <div className="scroll">
                <table>
                  <thead><tr><th>Игра</th><th>Игрок</th><th>Ставка</th><th>Итог</th><th>Множ.</th><th>Выплата</th></tr></thead>
                  <tbody>
                    {feedRows.map((f) => (
                      <tr key={f.id} className={f.player === account?.address ? 'me' : ''}>
                        <td>{FEED_NAME[f.game]}</td>
                        <td>{short(f.player)}</td>
                        <td>{fmt(sui(f.bet), 3)}</td>
                        <td><a href={`${EXPLORER}/tx/${f.digest}`} target="_blank" rel="noreferrer">{resultText(f)}</a></td>
                        <td className={f.won ? 'win' : 'lose'}>{multText(f)}</td>
                        <td className={f.payout > f.bet ? 'win' : 'lose'}>{f.payout > f.bet ? `+${fmt(sui(f.payout - f.bet), 3)}` : `−${fmt(sui(f.bet - f.payout), 3)}`}</td>
                      </tr>
                    ))}
                    {!feedRows.length && <tr><td colSpan={6} className="empty">Пока нет ставок</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>

        <section className="info">
              <div className="stats">
                <div className="stat"><span>Банк казино</span><b>{house ? fmt(sui(house.bank), 2) : '…'} SUI</b></div>
                <div className="stat"><span>Ставок сыграно</span><b>{house ? fmt(house.bets, 0) : '…'}</b></div>
                <div className="stat"><span>Оборот</span><b>{house ? fmt(sui(house.wagered), 1) : '…'} SUI</b></div>
                <div className="stat"><span>Преимущество казино</span><b>{isSlot ? '3,7%' : '2%'}</b></div>
              </div>
              <details className="about">
                <summary>Как играть и почему это честно</summary>
                <ol>
                  <li>Подключите кошелёк: MetaMask (расширение в Chrome, Brave или Firefox, при первом входе он попросит установить дополнение «Sui»), Slush (вход через Google) или «Кошелёк в браузере» без установки.</li>
                  <li>Нажмите «Получить SUI» вверху: это бесплатные тестовые монеты, не настоящие деньги.</li>
                  <li>Выберите игру и ставку. Результат приходит из блокчейна за 1–2 секунды.</li>
                </ol>
                <p>Каждая ставка — одна транзакция в смарт-контракте на Move в сети Sui testnet. Случайное число выдаёт сам блокчейн (Sui Randomness), его не может подменить ни игрок, ни казино. Любой результат можно проверить по ссылке на транзакцию.</p>
                <p className="links">
                  <a href={`${EXPLORER}/object/${PACKAGE}`} target="_blank" rel="noreferrer">Контракт</a>
                  <a href={`${EXPLORER}/object/${HOUSE}`} target="_blank" rel="noreferrer">Банк казино</a>
                  <a href="https://github.com/RTFGX/sui-casino" target="_blank" rel="noreferrer">Код</a>
                </p>
              </details>
            </section>
            </>
          )}
        </main>
      </div>

      <nav className="tabbar" aria-label="Разделы">
        {navItem('', 'Лобби', ico(I_HOME), view === 'lobby')}
        {navItem('atlas', 'Слоты', ico(I_SLOT), view === 'game' && SLOTS.includes(game))}
        {navItem('coin', 'Игры', ico(I_DICE), view === 'game' && !SLOTS.includes(game))}
        {navItem('partners', 'Партнёрам', ico(I_PART), view === 'partners')}
      </nav>
      <footer className="foot">Sui Casino · тестовая сеть Sui, без реальных денег</footer>
    </div>
  );
}
