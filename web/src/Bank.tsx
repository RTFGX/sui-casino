import { useCallback, useEffect, useState } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import { ConnectButton } from '@mysten/dapp-kit-react/ui';
import type { Transaction } from '@mysten/sui/transactions';
import { COINS, EXPLORER, LATEST, type Coin } from './config';
import {
  claimTx, depositBlock, depositTx, priceChange, readEpochs, readHolders, readPool, readPosition, settleTx, withdrawTx,
  type Epoch, type Holder, type MyPosition, type PoolState,
} from './pool';
import { sfx } from './sound';

const fmt = (v: number, d = 2) => v.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const pct = (v: number, d = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v) * 100, d)}%`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const when = (ms: number) => new Date(ms).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Rounded down to what the coin can hold. */
const units = (v: number, coin: Coin) => BigInt(Math.floor(v * coin.scale + 1e-6));

type Data = { coin: Coin['id']; pool: PoolState; epochs: Epoch[]; holders: Holder[]; mine: MyPosition | null };

export function Bank({ coin, setCoin, onBalance }: { coin: Coin; setCoin: (c: Coin) => void; onBalance: () => void }) {
  const account = useCurrentAccount();
  const client = useCurrentClient();
  const dAppKit = useDAppKit();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<'in' | 'out'>('in');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; digest?: string } | null>(null);

  const address = account?.address;
  const load = useCallback(async () => {
    const pool = await readPool(client, coin);
    const [epochs, holders, mine] = await Promise.all([readEpochs(client, pool), readHolders(client, pool), address ? readPosition(client, coin, pool, address) : null]);
    return { coin: coin.id, pool, epochs, holders, mine };
  }, [client, coin, address]);
  useEffect(() => {
    let live = true;
    const run = () => load().then((d) => { if (live) { setData(d); setFailed(false); } }).catch(() => { if (live) setFailed(true); });
    run();
    const t = setInterval(run, 15000);
    return () => { live = false; clearInterval(t); };
  }, [load]);

  async function send(tx: Transaction, done: string) {
    sfx.click(); setBusy(true); setMsg(null);
    try {
      const res = await dAppKit.signAndExecuteTransaction({ transaction: tx });
      if (res.FailedTransaction) throw new Error(res.FailedTransaction.status.error?.message || 'Транзакция не прошла');
      await client.core.waitForTransaction({ digest: res.Transaction.digest });
      setMsg({ ok: true, text: done, digest: res.Transaction.digest });
      setAmount('');
      setData(await load()); onBalance();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setMsg({ ok: false, text: /reject|cancel/i.test(m) ? 'Подпись отменена.' : /insufficient|balance/i.test(m) ? 'Недостаточно монет в кошельке.' : m });
    } finally { setBusy(false); }
  }

  // Values of the other coin must not be shown while the new ones are loading.
  const d = data?.coin === coin.id ? data : null;
  const p = d?.pool, mine = d?.mine;
  const amt = (v: number, dec = 2) => `${fmt(v / coin.scale, dec)} ${coin.sym}`;
  const val = (f: (p: PoolState) => string) => (p ? f(p) : '…');
  const now = Date.now();
  const due = !!p && p.shares > 0 && now >= p.nextSettleMs;
  const value = parseFloat(amount.replace(',', '.')) || 0;
  const pending = !!mine && (mine.pendingDeposit > 0 || mine.pendingShares > 0n);
  const locked = !!mine && now < mine.unlockMs;
  const block = p && address ? depositBlock(p, address, mine?.value ?? 0, value * coin.scale) : null;
  const raw = mine ? mine.value + mine.withdrawn - mine.deposited : 0;
  // Rounding in favour of the bank costs a few base units: that is a zero, not a loss.
  const result = Math.abs(raw) < coin.scale / 1e4 ? 0 : raw;
  const status = !p ? null : p.halted
    ? { cls: 'stop', text: 'Ставки остановлены до проверки' }
    : p.tight ? { cls: 'warn', text: 'Лимиты снижены вдвое' } : { cls: 'ok', text: 'Обычные лимиты' };
  const change = (days: number) => {
    if (!d) return '…';
    const c = priceChange(d.pool, d.epochs, days);
    return c === null ? 'нет данных' : pct(c);
  };

  const askWithdraw = () => {
    if (!mine) return;
    // Everything, or the part of the shares worth this much now.
    const all = value * coin.scale >= mine.value * 0.9999;
    const shares = all ? mine.shares : (mine.shares * units(value, coin)) / BigInt(mine.value);
    send(withdrawTx(coin, shares), 'Заявка на вывод принята. Она исполнится при ближайшем расчёте.');
  };

  return (
    <section className="partners bank">
      <div className="b-head">
        <div>
          <h1>Банк казино</h1>
          <p>Из банка платятся выигрыши, в него уходят проигрыши. На каждую монету свой банк. Все суммы на этой странице читаются из контракта.</p>
        </div>
        <div className="seg" role="group" aria-label="Монета банка">
          {Object.values(COINS).map((c) => <button key={c.id} className={c.id === coin.id ? 'on' : ''} aria-pressed={c.id === coin.id} disabled={busy} onClick={() => { sfx.click(); setCoin(c); setAmount(''); setMsg(null); }}>{c.sym}</button>)}
        </div>
      </div>
      {failed && !d && <p className="err-text">Не удалось прочитать банк из сети. Повторяем каждые 15 секунд.</p>}

      <div className="p-grid">
        <div className="p-stat"><span>В банке</span><b>{val((x) => fmt(x.bank / coin.scale))} <i>{coin.sym}</i></b></div>
        <div className="p-stat"><span>Цена доли</span><b>{val((x) => fmt(x.price, 4))} <i>{p && Math.abs(p.price - 1) >= 5e-5 ? `${pct(p.price - 1)} с запуска` : ''}</i></b></div>
        <div className="p-stat"><span>За 7 дней</span><b>{change(7)}</b></div>
        <div className="p-stat"><span>За 30 дней</span><b>{change(30)}</b></div>
      </div>

      <div className="b-cols">
        <div className="p-card">
          <h2>Ваша доля</h2>
          {!address ? (
            <div className="p-connect"><p>Подключите кошелёк, чтобы увидеть свою долю.</p><ConnectButton /></div>
          ) : !p || !mine ? <p className="p-note">Загружаем…</p> : (
            <>
              <dl className="b-list">
                <div><dt>Стоимость сейчас</dt><dd>{amt(mine.value, 4)}</dd></div>
                {mine.deposited > 0 && !mine.executed && <div><dt>Результат за всё время</dt><dd className={result < 0 ? 'neg' : result > 0 ? 'pos' : ''}>{result < 0 ? '−' : result > 0 ? '+' : ''}{amt(Math.abs(result), 4)}</dd></div>}
                {mine.shares > 0n && <div><dt>Можно вывести</dt><dd>{locked ? `с ${when(mine.unlockMs)}` : 'сейчас'}</dd></div>}
              </dl>
              {pending ? (
                <div className="b-pending">
                  <p>{mine.pendingDeposit > 0 ? `Вклад ${amt(mine.pendingDeposit, 4)}` : 'Вывод доли'}{mine.executed ? ' исполнен.' : ` ждёт расчёта ${when(p.nextSettleMs)}.`}</p>
                  {(mine.executed || due) && <button className="play" disabled={busy} onClick={() => send(claimTx(coin), mine.pendingDeposit > 0 ? 'Доля зачислена.' : 'Деньги отправлены на ваш кошелёк.')}>{busy ? 'Ждём сеть…' : mine.pendingDeposit > 0 ? 'Получить долю' : 'Забрать деньги'}</button>}
                </div>
              ) : (
                <>
                  <div className="seg wide">
                    <button className={tab === 'in' ? 'on' : ''} aria-pressed={tab === 'in'} onClick={() => setTab('in')}>Внести</button>
                    <button className={tab === 'out' ? 'on' : ''} aria-pressed={tab === 'out'} onClick={() => setTab('out')} disabled={mine.shares === 0n}>Вывести</button>
                  </div>
                  {tab === 'in' && block === 'closed' ? (
                    <p className="b-closed">Вклады пока закрыты. Сейчас в банке только деньги казино, посторонних вкладов контракт не принимает.</p>
                  ) : tab === 'out' && locked ? (
                    <p className="b-closed">Вклад заблокирован на 7 дней, вывести его можно с {when(mine.unlockMs)}.</p>
                  ) : (
                    <>
                      <div className="amount">
                        <input aria-label={tab === 'in' ? 'Сумма вклада' : 'Сумма вывода'} inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={busy} />
                        <span className="suffix">{coin.sym}</span>
                        {tab === 'out' && <button onClick={() => setAmount(String(mine.value / coin.scale))}>Всё</button>}
                      </div>
                      {tab === 'in' ? (
                        <button className="play" disabled={busy || !!block || value * coin.scale < p.minDeposit} onClick={() => send(depositTx(coin, units(value, coin)), 'Заявка на вклад принята. Она исполнится при ближайшем расчёте.')}>{busy ? 'Ждём сеть…' : 'Внести в банк'}</button>
                      ) : (
                        <button className="play" disabled={busy || value <= 0 || value * coin.scale > mine.value * 1.0001} onClick={askWithdraw}>{busy ? 'Ждём сеть…' : 'Подать заявку на вывод'}</button>
                      )}
                      <p className="p-note">{block === 'cap' ? 'Достигнут общий лимит вкладов.' : block === 'share' ? 'Один вкладчик может держать не больше 20% банка.'
                        : tab === 'in' ? `Минимум ${amt(p.minDeposit)}. Банк может потерять деньги, если игроки выиграют.` : 'Сумма посчитается по цене доли в момент расчёта.'}</p>
                    </>
                  )}
                </>
              )}
              {msg && <p className={msg.ok ? 'ok-text' : 'err-text'}>{msg.text} {msg.digest && <a href={`${EXPLORER}/tx/${msg.digest}`} target="_blank" rel="noreferrer">транзакция ↗</a>}</p>}
            </>
          )}
        </div>

        <div className="p-card">
          <h2>Состояние</h2>
          <dl className="b-list">
            <div><dt>Режим</dt><dd>{status ? <span className={`b-status ${status.cls}`}>{status.text}</span> : '…'}</dd></div>
            <div><dt>Просадка от максимума за 1–2 дня</dt><dd>{val((x) => `${fmt(x.drawdown * 100)}%`)}</dd></div>
            <div><dt>Максимальная ставка</dt><dd>{val((x) => amt(x.maxBet, 4))}</dd></div>
            <div><dt>Максимальная выплата</dt><dd>{val((x) => amt(x.maxPayout))}</dd></div>
            <div><dt>Ближайший расчёт</dt><dd>{val((x) => (due ? 'можно провести' : when(x.nextSettleMs)))}</dd></div>
            <div><dt>Доля казино в прибыли, всего</dt><dd>{val((x) => amt(x.fees, 4))}</dd></div>
            <div><dt>Начислено партнёрам к выплате</dt><dd>{val((x) => amt(x.owed, 4))}</dd></div>
          </dl>
          {due && address && !pending && <button className="b-ghost" disabled={busy} onClick={() => send(settleTx(coin), 'Расчёт проведён.')}>Провести расчёт</button>}
        </div>
      </div>

      <div className="p-card">
        <h2>Чьи деньги в банке</h2>
        {!d ? <p className="p-note">Загружаем…</p> : !d.holders.length ? <p className="p-note">Банк пуст.</p> : (
          <ul className="b-holders">
            {d.holders.slice(0, 5).map((h) => (
              <li key={h.owner}>
                <a href={`${EXPLORER}/account/${h.owner}`} target="_blank" rel="noreferrer">{short(h.owner)}</a>
                <span>{h.operator ? 'казино' : 'вкладчик'}</span>
                <b>{fmt(h.share * 100)}%</b>
              </li>
            ))}
          </ul>
        )}
        <p className="p-note">Казино держит свои деньги в банке на тех же условиях, что и все: доля, срок 7 дней, вывод раз в сутки.</p>
      </div>

      <div className="p-card">
        <h2>Правила банка</h2>
        <ul className="p-steps">
          <li><b>Прибыль 70 на 30.</b> 70% остаётся вкладчикам и повышает цену доли, 30% получает казино. Казино берёт свою часть только с прибыли выше прошлого максимума цены доли.</li>
          <li><b>Вклады и выводы раз в сутки.</b> Заявки исполняются вместе, по одной цене, в момент расчёта. Вклад нельзя вывести первые 7 дней.</li>
          <li><b>Ставка не больше 1/10 000 банка.</b> Один раунд может выплатить не больше 10% банка.</li>
          <li><b>Защита от просадки.</b> Если банк упал на 3%, лимиты снижаются вдвое. Если на 10%, ставки останавливаются до ручной проверки. Вывод вкладов при этом работает.</li>
          <li><b>Казино не может забрать деньги вкладчиков.</b> В контракте банка нет функции вывода для администратора. Партнёрам платит казино из своей доли. Контракт обновляемый, все его версии видны в блокчейне.</li>
        </ul>
        <p className="links"><a href={`${EXPLORER}/object/${coin.pool}`} target="_blank" rel="noreferrer">Банк {coin.sym} в блокчейне</a><a href={`${EXPLORER}/object/${LATEST}`} target="_blank" rel="noreferrer">Контракт</a><a href="https://github.com/RTFGX/sui-casino/blob/main/casino/sources/pool.move" target="_blank" rel="noreferrer">Код банка</a></p>
      </div>

      {!!d?.epochs.length && (
        <div className="p-card">
          <h2>Последние расчёты</h2>
          <div className="scroll b-table">
            <table>
              <thead><tr><th>Время</th><th>Цена доли</th><th>Казино</th><th>Внесено</th><th>Выведено</th></tr></thead>
              <tbody>{d.epochs.slice(0, 7).map((e) => <tr key={e.index}><td>{when(e.timeMs)}</td><td>{fmt(e.price, 4)}</td><td>{fmt(e.fee / coin.scale, 4)}</td><td>{fmt(e.deposited / coin.scale)}</td><td>{fmt(e.withdrawn / coin.scale)}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
