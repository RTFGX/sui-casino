import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import { ConnectButton } from '@mysten/dapp-kit-react/ui';
import { Transaction, coinWithBalance } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { requestTestSui } from './faucet';
import { CoinStage, CrashStage, DiceStage, type Outcome, type Phase } from './Stage';
import { EXPLORER, HOUSE, MIN_BET, MIST, PACKAGE } from './config';

type Game = 'coin' | 'dice' | 'crash';

const HouseBcs = bcs.struct('House', {
  id: bcs.Address,
  bank: bcs.u64(),
  max_bet: bcs.u64(),
  paused: bcs.bool(),
  bets: bcs.u64(),
  wagered: bcs.u64(),
  paid_out: bcs.u64(),
});

const BetBcs = bcs.struct('BetSettled', {
  game: bcs.u8(),
  player: bcs.Address,
  bet: bcs.u64(),
  choice: bcs.u64(),
  result: bcs.u64(),
  won: bcs.bool(),
  payout: bcs.u64(),
});

type HouseState = { bank: number; maxBet: number; paused: boolean; bets: number; wagered: number; paid: number };
type Bet = { game: number; bet: number; choice: number; result: number; won: boolean; payout: number; digest: string };

const sui = (mist: number) => mist / MIST;
const fmt = (v: number, d = 3) => v.toLocaleString('ru-RU', { maximumFractionDigits: d });
const GAMES: { id: Game; name: string }[] = [
  { id: 'coin', name: 'Монетка' },
  { id: 'dice', name: 'Кости' },
  { id: 'crash', name: 'Краш' },
];

function describe(b: Bet) {
  if (b.game === 0) return { pick: b.choice === 0 ? 'Орёл' : 'Решка', res: b.result === 0 ? 'Орёл' : 'Решка' };
  if (b.game === 1) return { pick: `≤ ${b.choice}`, res: String(b.result) };
  return { pick: `${(b.choice / 100).toFixed(2)}×`, res: `${(b.result / 100).toFixed(2)}×` };
}

export default function App() {
  const account = useCurrentAccount();
  const client = useCurrentClient();
  const dAppKit = useDAppKit();

  const [house, setHouse] = useState<HouseState | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [game, setGame] = useState<Game>('coin');
  const [amount, setAmount] = useState('0.1');
  const [side, setSide] = useState(0);
  const [target, setTarget] = useState(49);
  const [crashX, setCrashX] = useState('2.00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [last, setLast] = useState<Bet | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [pending, setPending] = useState<Bet | null>(null);
  const outcome: Outcome = pending ?? last;
  const onDone = useCallback(() => {
    setPending((b) => {
      if (b) { setLast(b); setHistory((h) => [b, ...h].slice(0, 20)); }
      return null;
    });
    setPhase('idle');
  }, []);
  const [history, setHistory] = useState<Bet[]>([]);
  const [faucet, setFaucet] = useState<{ state: 'idle' | 'work' | 'ok' | 'err'; pct?: number; msg?: string }>({ state: 'idle' });

  async function getSui() {
    if (!account) return;
    setFaucet({ state: 'work', pct: 0 });
    try {
      const r = await requestTestSui(account.address, (d, exp) => setFaucet({ state: 'work', pct: Math.min(99, Math.round((100 * d) / exp)) }));
      setFaucet({ state: 'ok', msg: `Пришло ${r.amount / MIST} SUI` });
      setTimeout(() => loadBalance().catch(() => {}), 1500);
    } catch (e) {
      setFaucet({ state: 'err', msg: e instanceof Error ? e.message : String(e) });
    }
  }

  const loadHouse = useCallback(async () => {
    const { object } = await client.core.getObject({ objectId: HOUSE, include: { content: true } });
    const h = HouseBcs.parse(object.content!);
    setHouse({
      bank: Number(h.bank), maxBet: Number(h.max_bet), paused: h.paused,
      bets: Number(h.bets), wagered: Number(h.wagered), paid: Number(h.paid_out),
    });
  }, [client]);

  const loadBalance = useCallback(async () => {
    if (!account) return setBalance(null);
    const { balance } = await client.core.getBalance({ owner: account.address });
    setBalance(Number(balance.balance));
  }, [client, account]);

  useEffect(() => { loadHouse().catch(() => {}); const t = setInterval(() => loadHouse().catch(() => {}), 15000); return () => clearInterval(t); }, [loadHouse]);
  useEffect(() => { loadBalance().catch(() => {}); const t = setInterval(() => loadBalance().catch(() => {}), 10000); return () => clearInterval(t); }, [loadBalance]);

  const crashTarget = Math.round(parseFloat(crashX.replace(',', '.')) * 100) || 0;
  const multiplier = game === 'coin' ? 1.96 : game === 'dice' ? 98 / target : crashTarget / 100;
  const chance = game === 'coin' ? 50 : game === 'dice' ? target : crashTarget ? 98 / (crashTarget / 100) : 0;

  const maxBet = useMemo(() => {
    if (!house || multiplier <= 1) return 0;
    const byRisk = Math.floor(house.bank / 20 / (multiplier - 1));
    return Math.min(house.maxBet, byRisk);
  }, [house, multiplier]);

  const amountNum = parseFloat(amount.replace(',', '.')) || 0;
  const valid =
    amountNum >= MIN_BET && amountNum * MIST <= maxBet &&
    (game !== 'crash' || (crashTarget >= 101 && crashTarget <= 10000));

  async function play() {
    if (!account) return;
    setError(''); setBusy(true); setLast(null); setPhase('wait');
    try {
      const tx = new Transaction();
      const coin = coinWithBalance({ balance: BigInt(Math.round(amountNum * MIST)) });
      const args = [tx.object(HOUSE), tx.object.random(), coin];
      if (game === 'coin') tx.moveCall({ target: `${PACKAGE}::casino::coin_flip`, arguments: [...args, tx.pure.u8(side)] });
      if (game === 'dice') tx.moveCall({ target: `${PACKAGE}::casino::dice`, arguments: [...args, tx.pure.u8(target)] });
      if (game === 'crash') tx.moveCall({ target: `${PACKAGE}::casino::crash`, arguments: [...args, tx.pure.u64(crashTarget)] });

      const res = await dAppKit.signAndExecuteTransaction({ transaction: tx });
      if (res.FailedTransaction) throw new Error(res.FailedTransaction.status.error?.message || 'Транзакция не прошла');
      const digest = res.Transaction.digest;
      const full = await client.core.waitForTransaction({ digest, include: { events: true } });
      const ev = (full.Transaction?.events || []).find((e) => e.eventType.endsWith('::casino::BetSettled'));
      if (ev) {
        const p = BetBcs.parse(ev.bcs);
        const b: Bet = {
          game: p.game, bet: Number(p.bet), choice: Number(p.choice), result: Number(p.result),
          won: p.won, payout: Number(p.payout), digest,
        };
        setPending(b);
        setPhase('reveal');
      } else setPhase('idle');
      loadHouse(); loadBalance();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setPhase('idle');
      setError(/reject|cancel/i.test(msg) ? 'Подпись отменена.' : /insufficient|balance/i.test(msg) ? 'Недостаточно SUI на кошельке. Пополните его на faucet.' : msg);
    } finally {
      setBusy(false);
    }
  }

  const faucetUrl = `https://faucet.sui.io/?network=testnet${account ? `&address=${account.address}` : ''}`;

  return (
    <div className="page">
      <header className="top">
        <div className="brand">
          <span className="logo">Sui Casino</span>
          <span className="tag">testnet</span>
        </div>
        <ConnectButton />
      </header>

      <main className="wrap">
        <section className="stats">
          <div><span>Банк казино</span><b>{house ? fmt(sui(house.bank), 2) : '…'} SUI</b></div>
          <div><span>Ставок</span><b>{house ? fmt(house.bets, 0) : '…'}</b></div>
          <div><span>Ваш баланс</span><b>{balance === null ? '—' : `${fmt(sui(balance))} SUI`}</b></div>
        </section>

        {account && (
          <section className="acct">
            <span>Кошелёк <code data-addr={account.address}>{account.address.slice(0, 8)}…{account.address.slice(-6)}</code></span>
            {faucet.state === 'work' ? (
              <span>Кран считает задачу… {faucet.pct}%</span>
            ) : (
              <button className="linkbtn" onClick={getSui}>Получить 1 тестовый SUI</button>
            )}
            {faucet.msg && <span className={faucet.state === 'ok' ? 'pos' : 'neg'}>{faucet.msg}</span>}
          </section>
        )}

        <section className="card">
          <nav className="tabs" role="tablist">
            {GAMES.map((g) => (
              <button key={g.id} role="tab" aria-selected={game === g.id} className={game === g.id ? 'on' : ''}
                disabled={phase !== 'idle'} onClick={() => { setGame(g.id); setLast(null); setError(''); }}>
                {g.name}
              </button>
            ))}
          </nav>

          {game === 'coin' && <CoinStage phase={phase} outcome={outcome} side={side} onDone={onDone} />}
          {game === 'dice' && <DiceStage phase={phase} outcome={outcome} target={target} onDone={onDone} />}
          {game === 'crash' && <CrashStage phase={phase} outcome={outcome} target={crashTarget >= 101 ? crashTarget : 200} onDone={onDone} />}

          <div className="game">
            {game === 'coin' && (
              <div className="field">
                <label>Ваш выбор</label>
                <div className="seg">
                  {['Орёл', 'Решка'].map((n, i) => (
                    <button key={n} className={side === i ? 'on' : ''} onClick={() => setSide(i)}>{n}</button>
                  ))}
                </div>
              </div>
            )}

            {game === 'dice' && (
              <div className="field">
                <label htmlFor="target">Выпадет число от 1 до 100. Выигрыш, если оно не больше <b>{target}</b></label>
                <input id="target" type="range" min={1} max={95} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
              </div>
            )}

            {game === 'crash' && (
              <div className="field">
                <label htmlFor="cx">Множитель, на котором вы забираете выигрыш (1.01–100)</label>
                <input id="cx" inputMode="decimal" value={crashX} onChange={(e) => setCrashX(e.target.value)} />
                <div className="chips">
                  {['1.5', '2', '3', '5', '10'].map((v) => (
                    <button key={v} onClick={() => setCrashX(Number(v).toFixed(2))}>{v}×</button>
                  ))}
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="amt">Ставка, SUI</label>
              <input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              <div className="chips">
                {['0.05', '0.1', '0.25'].map((v) => <button key={v} onClick={() => setAmount(v)}>{v}</button>)}
                <button onClick={() => setAmount(String(Math.floor(sui(maxBet) * 1000) / 1000))}>макс</button>
              </div>
            </div>

            <dl className="odds">
              <div><dt>Шанс</dt><dd>{fmt(chance, 2)}%</dd></div>
              <div><dt>Выплата</dt><dd>{fmt(multiplier, 4)}×</dd></div>
              <div><dt>Выигрыш</dt><dd>{fmt(amountNum * multiplier, 4)} SUI</dd></div>
              <div><dt>Макс. ставка</dt><dd>{fmt(sui(maxBet), 3)} SUI</dd></div>
            </dl>

            {account ? (
              <button className="play" disabled={!valid || busy || phase !== 'idle' || house?.paused} onClick={play}>
                {phase === 'wait' ? 'Ждём блокчейн…' : phase === 'reveal' ? 'Смотрим результат…' : 'Сделать ставку'}
              </button>
            ) : (
              <p className="hint">Подключите кошелёк, чтобы играть.</p>
            )}
            {!valid && account && <p className="hint">Ставка от {MIN_BET} до {fmt(sui(maxBet), 3)} SUI.</p>}
            {error && <p className="err">{error}</p>}

            {last && (
              <div className={`result ${last.won ? 'win' : 'lose'}`} aria-live="polite">
                <div className="big">{describe(last).res}</div>
                <div>
                  {last.won ? `Выигрыш ${fmt(sui(last.payout), 4)} SUI` : `Проигрыш ${fmt(sui(last.bet), 4)} SUI`}
                  {' · '}<a href={`${EXPLORER}/tx/${last.digest}`} target="_blank" rel="noreferrer">транзакция</a>
                </div>
              </div>
            )}
          </div>
        </section>

        {history.length > 0 && (
          <section className="card">
            <h2>Ваши ставки в этой сессии</h2>
            <table className="hist">
              <thead><tr><th>Игра</th><th>Выбор</th><th>Итог</th><th>Сумма</th></tr></thead>
              <tbody>
                {history.map((b) => {
                  const d = describe(b);
                  return (
                    <tr key={b.digest}>
                      <td>{GAMES[b.game].name}</td>
                      <td>{d.pick}</td>
                      <td><a href={`${EXPLORER}/tx/${b.digest}`} target="_blank" rel="noreferrer">{d.res}</a></td>
                      <td className={b.won ? 'pos' : 'neg'}>{b.won ? `+${fmt(sui(b.payout - b.bet), 4)}` : `−${fmt(sui(b.bet), 4)}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        <section className="card text">
          <h2>Как начать</h2>
          <ol>
            <li>Нажмите «Connect Wallet». Подойдёт MetaMask (нужно расширение MetaMask в Chrome, Brave или Firefox; при первом входе он попросит установить дополнение «Sui»), кошелёк Slush (вход через Google) или «Кошелёк в браузере» (без установки, ключ хранится в этом браузере, только для тестнета).</li>
            <li>Нажмите «Получить 1 тестовый SUI» под балансом. Браузер 10–60 секунд решает задачу крана, вкладку не закрывайте. Запасной вариант: <a href={faucetUrl} target="_blank" rel="noreferrer">faucet.sui.io</a>. Это не настоящие деньги.</li>
            <li>Выберите игру, ставку и нажмите «Сделать ставку». Результат приходит за пару секунд.</li>
          </ol>
          <h2>Почему это честно</h2>
          <p>
            Вся игра происходит в смарт-контракте на Move в сети Sui testnet. Случайное число выдаёт сам блокчейн (Sui Randomness),
            ни игрок, ни казино не могут его подменить. Ставка и выплата проходят в одной транзакции, преимущество казино 2% во всех играх.
          </p>
          <p className="links">
            <a href={`${EXPLORER}/object/${PACKAGE}`} target="_blank" rel="noreferrer">Контракт</a>
            <a href={`${EXPLORER}/object/${HOUSE}`} target="_blank" rel="noreferrer">Банк казино</a>
          </p>
        </section>
      </main>

      <footer className="foot">Тестовая версия. Только тестовые SUI, без реальных денег.</footer>
    </div>
  );
}
