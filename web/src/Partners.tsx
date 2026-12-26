import { useCallback, useEffect, useState } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import { ConnectButton } from '@mysten/dapp-kit-react/ui';
import { EXPLORER, LATEST } from './config';
import { claimTx, modeTx, readAffStats, refLink, type AffMode, type AffStats, type AffTerms, type CoinStats } from './referral';
import type { Transaction } from '@mysten/sui/transactions';
import { sfx } from './sound';
import { confetti } from './fx';

const fmt = (v: number, d = 3) => v.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: 0 });
/** Terms set on testnet, shown until the live ones are loaded from the contract. */
const DEFAULT_TERMS: AffTerms = { turnover: 0.5, rev: 0.6, revLimit: 0.8 };
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function Partners({ referrer, onBalance }: { referrer: string | null | undefined; onBalance: () => void }) {
  const account = useCurrentAccount();
  const client = useCurrentClient();
  const dAppKit = useDAppKit();
  const [stats, setStats] = useState<AffStats | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; digest?: string } | null>(null);

  const load = useCallback(async () => {
    if (!account) return setStats(null);
    setStats(await readAffStats(client, account.address));
  }, [client, account]);
  useEffect(() => { load().catch(() => {}); const t = setInterval(() => load().catch(() => {}), 12000); return () => clearInterval(t); }, [load]);

  const link = account ? refLink(account.address) : '';
  const terms = stats?.terms ?? DEFAULT_TERMS;
  // Turnover commission = stake x house edge x share. Edges as in the contract, in percent.
  const rate = (edge: number) => `${fmt(edge * terms.turnover, 2)}%`;
  const pct = (v: number) => `${fmt(v * 100, 1)}%`;
  const coins = stats?.coins ?? [];
  const sum = (c: CoinStats, k: 'bets' | 'wagered' | 'claimable' | 'claimed') => c.rev[k] + c.turnover[k];
  /** One value per coin: "1,5 SUI · 20 tUSDC". Coins without any are left out. */
  const amounts = (f: (c: CoinStats) => number, d: number) => {
    if (!stats) return '…';
    const parts = coins.filter((c) => f(c) > 0).map((c) => `${fmt(f(c) / c.coin.scale, d)} ${c.coin.sym}`);
    return parts.length ? parts.join(' · ') : '0';
  };
  const canClaim = coins.some((c) => c.ready > 0);
  const waits = coins.some((c) => sum(c, 'claimable') > c.ready);

  async function copy() {
    await navigator.clipboard.writeText(link).catch(() => {});
    sfx.click(); setCopied(true); setTimeout(() => setCopied(false), 1800);
  }
  async function send(tx: Transaction, done: string, celebrate = false) {
    setBusy(true); setMsg(null);
    try {
      const res = await dAppKit.signAndExecuteTransaction({ transaction: tx });
      if (res.FailedTransaction) throw new Error(res.FailedTransaction.status.error?.message || 'Транзакция не прошла');
      await client.core.waitForTransaction({ digest: res.Transaction.digest });
      if (celebrate) { sfx.win(); confetti(0.5, 0.4, 120); }
      setMsg({ ok: true, text: done, digest: res.Transaction.digest });
      load().catch(() => {}); onBalance();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setMsg({ ok: false, text: /reject|cancel/i.test(m) ? 'Подпись отменена.' : m });
    } finally { setBusy(false); }
  }
  const claim = () => send(claimTx(coins), `Выведено на ваш кошелёк: ${amounts((c) => c.ready, 4)}.`, true);
  const choose = (mode: AffMode) => {
    if (!stats || stats.mode === mode || busy) return;
    sfx.click();
    send(modeTx(mode), `Новые игроки будут закрепляться с долей ${mode === 1 ? 'с оборота' : 'с проигрыша'}.`);
  };

  return (
    <section className="partners">
      <div className="p-hero">
        <div>
          <span className="p-kicker">Партнёрская программа</span>
          <h1>До {rate(4)} с каждой ставки игроков, которых вы привели</h1>
          <p>Учёт и выплаты делает сам смарт-контракт. Вы сами выбираете, получать долю с оборота или с проигрыша игроков. Выплата идёт из доли казино в прибыли, вывод одной транзакцией и без заявок.</p>
        </div>
        <div className="p-badge"><b>{rate(4)}</b><span>с оборота<br />пожизненно</span></div>
      </div>

      {!account ? (
        <div className="p-card p-connect"><p>Подключите кошелёк, чтобы получить свою партнёрскую ссылку.</p><ConnectButton /></div>
      ) : (
        <>
          <div className="p-card">
            <div className="p-label">Ваша ссылка</div>
            <div className="p-link">
              <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Партнёрская ссылка" />
              <button className="p-copy" onClick={copy}>{copied ? 'Скопировано' : 'Копировать'}</button>
            </div>
            <p className="p-note">Игрок, открывший сайт по этой ссылке, навсегда закрепляется за вами при первой ставке.</p>
          </div>

          <div className="p-card">
            <div className="p-label">Как считать вашу долю</div>
            <div className="p-modes" role="radiogroup" aria-label="Как считать вашу долю">
              <button role="radio" aria-checked={stats?.mode === 1} disabled={!stats || busy} onClick={() => choose(1)}>
                <b>С оборота</b><span>{rate(2)}–{rate(4)} с каждой ставки, выиграл игрок или проиграл. В минус уйти нельзя.</span>
              </button>
              <button role="radio" aria-checked={stats?.mode === 0} disabled={!stats || busy} onClick={() => choose(0)}>
                <b>С проигрыша</b><span>{pct(terms.rev)} от чистого проигрыша игроков. Их выигрыши вычитаются, минус переносится.</span>
              </button>
            </div>
            <p className="p-note">Выбор действует для игроков, которые придут после него. У тех, кто уже закреплён за вами, режим не меняется.</p>
          </div>

          <div className="p-grid">
            <div className="p-stat"><span>Игроков привлечено</span><b>{stats ? fmt(stats.players, 0) : '…'}</b></div>
            <div className="p-stat"><span>Ставок</span><b>{stats ? fmt(coins.reduce((n, c) => n + sum(c, 'bets'), 0), 0) : '…'}</b></div>
            <div className="p-stat"><span>Оборот игроков</span><b className="sm">{amounts((c) => sum(c, 'wagered'), 2)}</b></div>
            <div className="p-stat"><span>Начислено за всё время</span><b className="sm">{amounts((c) => sum(c, 'claimable') + sum(c, 'claimed'), 4)}</b></div>
          </div>

          <div className="p-card p-claim">
            <div>
              <div className="p-label">Доступно к выводу</div>
              <div className="p-amount">{amounts((c) => c.ready, 4)}</div>
              {waits && <div className="p-sub">Начислено больше: {amounts((c) => sum(c, 'claimable') - c.ready, 4)} станет доступно, когда у казино появится прибыль. Вкладчики банка эти выплаты не оплачивают.</div>}
              <div className="p-sub">Уже выведено: {amounts((c) => sum(c, 'claimed'), 4)}</div>
            </div>
            <button className="play" disabled={busy || !canClaim} onClick={claim}>
              {busy && <span className="spinner" />}{busy ? 'Ждём сеть…' : 'Вывести на кошелёк'}
            </button>
          </div>
          {msg && <p className={msg.ok ? 'ok-text' : 'err-text'}>{msg.text} {msg.digest && <a href={`${EXPLORER}/tx/${msg.digest}`} target="_blank" rel="noreferrer">транзакция ↗</a>}</p>}
          {referrer && <p className="p-sub">Вас самого пригласил {short(referrer)}.</p>}
        </>
      )}

      <div className="p-card">
        <h2>Как это работает</h2>
        <ol className="p-steps">
          <li><b>Делитесь ссылкой.</b> В ней ваш адрес кошелька, никакой регистрации не нужно.</li>
          <li><b>Игрок делает первую ставку.</b> В ту же транзакцию контракт записывает, что его привели вы. Изменить это потом нельзя ни игроку, ни казино.</li>
          <li><b>Доля с оборота.</b> {rate(2)} от суммы каждой ставки в монетке, костях и краше, {rate(4)} в «Призме» и «Небесном оракуле», {rate(3.7)} в «Звёздном атласе», {rate(3.6)} при покупке бонуса. Крупный выигрыш игрока начисленное не уменьшает.</li>
          <li><b>Доля с проигрыша.</b> {pct(terms.rev)} от разницы между ставками и выигрышами ваших игроков. За всё время выплачивается не больше {pct(terms.revLimit)} математического преимущества казино с их оборота, остальное не сгорает и открывается по мере новых ставок.</li>
          <li><b>Выводите когда угодно.</b> Кнопка «Вывести» переводит начисленное на ваш кошелёк из доли казино в прибыли банка. Деньги вкладчиков на это не идут. Если доли пока не хватает, остаток ждёт и не сгорает.</li>
        </ol>
        <p className="p-sub">Два режима считаются отдельно: минус по одному не уменьшает долю по другому. Себя пригласить нельзя. Проценты меняет только администратор, и только для новых ставок, уже начисленное не трогается.</p>
        <p className="links"><a href={`${EXPLORER}/object/${LATEST}`} target="_blank" rel="noreferrer">Контракт</a><a href="https://github.com/RTFGX/sui-casino/blob/main/casino/sources/affiliate.move" target="_blank" rel="noreferrer">Код партнёрки</a></p>
      </div>
    </section>
  );
}
