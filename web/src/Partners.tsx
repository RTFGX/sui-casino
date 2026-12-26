import { useCallback, useEffect, useState } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import { ConnectButton } from '@mysten/dapp-kit-react/ui';
import { EXPLORER, LATEST, MIST } from './config';
import { claimTx, readAffStats, refLink, type AffStats } from './referral';
import { sfx } from './sound';
import { confetti } from './fx';

const fmt = (v: number, d = 3) => v.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const sui = (m: number) => m / MIST;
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
  const share = stats ? stats.shareBps / 100 : 30;
  const ngr = stats ? stats.wagered - stats.wonByPlayers : 0;

  async function copy() {
    await navigator.clipboard.writeText(link).catch(() => {});
    sfx.click(); setCopied(true); setTimeout(() => setCopied(false), 1800);
  }
  async function claim() {
    if (!stats?.claimable) return;
    setBusy(true); setMsg(null);
    try {
      const res = await dAppKit.signAndExecuteTransaction({ transaction: claimTx() });
      if (res.FailedTransaction) throw new Error(res.FailedTransaction.status.error?.message || 'Транзакция не прошла');
      await client.core.waitForTransaction({ digest: res.Transaction.digest });
      sfx.win(); confetti(0.5, 0.4, 120);
      setMsg({ ok: true, text: `Выведено ${fmt(sui(stats.claimable), 4)} SUI на ваш кошелёк.`, digest: res.Transaction.digest });
      load(); onBalance();
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setMsg({ ok: false, text: /reject|cancel/i.test(m) ? 'Подпись отменена.' : m });
    } finally { setBusy(false); }
  }

  return (
    <section className="partners">
      <div className="p-hero">
        <div>
          <span className="p-kicker">Партнёрская программа</span>
          <h1>{fmt(share, 1)}% дохода казино с каждого игрока, которого вы привели</h1>
          <p>Учёт и выплаты делает сам смарт-контракт. Каждая ставка ваших игроков записывается в блокчейн, а вашу долю можно вывести в любой момент одной транзакцией, без заявок и ожидания.</p>
        </div>
        <div className="p-badge"><b>{fmt(share, 1)}%</b><span>RevShare<br />пожизненно</span></div>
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

          <div className="p-grid">
            <div className="p-stat"><span>Игроков привлечено</span><b>{stats ? fmt(stats.players, 0) : '…'}</b></div>
            <div className="p-stat"><span>Ставок</span><b>{stats ? fmt(stats.bets, 0) : '…'}</b></div>
            <div className="p-stat"><span>Оборот игроков</span><b>{stats ? fmt(sui(stats.wagered), 3) : '…'} <i>SUI</i></b></div>
            <div className="p-stat"><span>Доход казино с них</span><b className={ngr < 0 ? 'neg' : ''}>{stats ? fmt(sui(ngr), 3) : '…'} <i>SUI</i></b></div>
          </div>

          <div className="p-card p-claim">
            <div>
              <div className="p-label">Доступно к выводу</div>
              <div className="p-amount">{stats ? fmt(sui(stats.claimable), 4) : '…'} <i>SUI</i></div>
              <div className="p-sub">Уже выведено: {stats ? fmt(sui(stats.claimed), 4) : '…'} SUI</div>
            </div>
            <button className="play" disabled={busy || !stats?.claimable} onClick={claim}>
              {busy && <span className="spinner" />}{busy ? 'Выводим…' : 'Вывести на кошелёк'}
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
          <li><b>Каждая его ставка идёт в ваш учёт.</b> Проиграл игрок, ваша доля растёт на {fmt(share, 1)}% от проигрыша. Выиграл, уменьшается на {fmt(share, 1)}% от выигрыша. Учитываются все игры, включая слоты и покупку бонуса.</li>
          <li><b>Выводите когда угодно.</b> Кнопка «Вывести» переводит начисленное прямо из банка казино на ваш кошелёк.</li>
        </ol>
        <p className="p-sub">Если ваши игроки в сумме в плюсе, доля отрицательная, и выплаты начнутся, когда казино отыграет этот минус (так устроены все честные RevShare-программы). Себя пригласить нельзя. Выплаты за всё время ограничены половиной математического преимущества казино: 1% оборота в монетке, костях и краше, 1,8–2% в слотах. Начисленное сверх этого не сгорает и открывается по мере оборота. Процент меняет только администратор, новые ставки считаются по новому проценту, уже начисленное не трогается.</p>
        <p className="links"><a href={`${EXPLORER}/object/${LATEST}`} target="_blank" rel="noreferrer">Контракт</a><a href="https://github.com/RTFGX/sui-casino/blob/main/casino/sources/affiliate.move" target="_blank" rel="noreferrer">Код партнёрки</a></p>
      </div>
    </section>
  );
}
