# Sui Casino (testnet)

Simple casino games that run fully on-chain on **Sui testnet**, with randomness from Sui's native `0x8::random`.

- **Coin flip**: pick heads or tails, pays 1.96×.
- **Dice**: roll 1–100, win if roll ≤ target (1–95), pays 98 / target.
- **Crash (instant)**: pick a cash-out multiplier 1.01×–100×; a crash point is drawn, win if it is ≥ your target.

House edge is 2% on every game. Each bet is placed and settled in one transaction.

## Live deployment (testnet)

| Object | ID |
| --- | --- |
| Package, first version (event types) | `0x3bc2d2f9be4ad2be8cb72e5c31a127d452bbb4756ba95995c10a7361f3ea4820` |
| Package v12 (current) | `0xd9d1a25c5f0246799b944c4d618eb6585f490d7e01941b1129bd3642d22d2459` |
| Package v11 (events of the pools) | `0x9eec5cfc0cbb746c09a44868af65fc74b83b3c51935fdf0a5d51c7b1e78641dc` |
| Pool SUI | `0x89dae6a8fcd24ae07f06fabca327763f2145ecb3c0bf0a3570d1484d16363d58` |
| Pool tUSDC | `0xb77e35a8f2d15d78332a7dae5772fa86e7cd4bb180265f31815b7003cb36f613` |
| tUSDC (play money, `testcoin/`) | `0x213894353e30b40affcb2ae6ff13b1ed27f98f966830900f9711fa31b7c7fb44::tusdc::TUSDC` |
| House (settings, affiliate bindings, old bank) | `0xcb79f556c5cdc94a229204a30d6055f8463282295a620434464f8bf1e4ea4a72` |
| AdminCap | `0x63e5ec57d994989a0bf99a76edd05899c982831be812ef78fa297dc705875ff9` |

## Layout

- `casino/` – Move package. `casino.move` has the table games, `pool.move` the books of the depositor pools, `lp.move` their public functions. `sui move test` runs the unit tests in `tests/`.
- `testcoin/` – tUSDC, a coin anyone can mint, in place of USDC on testnet.
- `web/` – React + Vite site using `@mysten/dapp-kit-react` (Slush wallet or a burner wallet). Talks to the public testnet fullnode over gRPC-web; no own node or backend.
- `deploy/` – Node scripts used to publish the package and manage it: `pool.mjs` for pools and test bets (commands at the top of the file), `admin.mjs` for House. The `*loop` and `fill.mjs` scripts were written for v10 and earlier. They read the key from `~/.sui/sui_config/sui.keystore`.
- `tools/faucet.py` – requests testnet SUI through the faucet's v3 proof-of-work API.
- `.github/workflows/pages.yml` – builds `web/` and publishes it to GitHub Pages on every push to `main`.

## Seven slots (`slot_kit.move` and one module per slot)

| Slot | Mechanic | RTP | RTP of a bought bonus (100x) |
| --- | --- | --- | --- |
| `pearl` | 5x3, 10 lines; the diver collects the pearls in free spins | 96.2% | 94.1% |
| `honey` | 7x7 clusters, tumbles, sticky cell multipliers up to 32x | 95.7% | 95.3% |
| `fjord` | 6 reels of 2-7 symbols, up to 117,649 ways, growing multiplier | 96.2% | 95.7% |
| `caravan` | 5x3, 20 lines, hold and win with a 1000x top prize | 96.1% | no buy |
| `gelato` | 6x5, 8+ anywhere, multipliers up to 100x in free spins | 96.5% | 89.6% |
| `cats` | 5x3, 20 lines, sticky 2x and 3x wilds | 96.1% | 94.9% |
| `tea` | 5x4, 1024 ways, gold frames turn into wilds, multiplier ladder | 96.1% | 93.6% |

A round wins at most 5000x. At the largest bet the 10% pool limit already applies at 1000x and lowers the RTP: least in `tea` and `gelato`, most in `honey` (92.3%, bought 86.6%).

All numbers are set in `tools/slots/seven/config.mjs`:

- `node gen.mjs all` writes them to the contracts, the simulator and the site.
- `./run.sh` measures the RTP over 1 billion rounds per slot (about 15 minutes on 4 cores; the last run is in `results.txt`). Set `edgeBps` from it, never above 100% - RTP, because the affiliate commission is based on it.
- `node check.mjs` plays the same random draws through the contracts, the simulator and the site and compares every round.
- `deploy/gas-seven.mjs` measures the gas on testnet. The dearest round seen cost 0.14 SUI (`honey`, bought bonus).

The event `slot_kit::SlotRound` holds every random draw, so anyone can replay a round (`web/src/slots/seven/games.ts`).

## Safety rules in the contract

- Random functions are private `entry` functions, so other contracts cannot wrap them and revert bad outcomes.
- The losing path never uses more gas or creates more objects than the winning path, so a gas-budget trick cannot cancel only losses. Re-check this after any change to a game.
- Affiliate commission is always below the house edge of the referred turnover, so self-referral through spare addresses cannot turn the odds.
- Old package versions stay callable for ever on Sui. After an upgrade run `admin.mjs minversion <VERSION>` to switch them off. For v1-v7 this uses the old `House.paused` flag; the current pause flag is a dynamic field (`is_paused`).
- A base bet is at most 1/10,000 of the pool (a table win is then at most 1% of it) and a round pays at most 10% of the pool. These limits are constants; the `AdminCap` can only add a lower absolute limit and pause.

Testnet only. Not audited.

## Банк вкладчиков (on-chain)

Модули `casino::pool` (учёт) и `casino::lp` (функции). На каждую монету свой пул, ставка играет против пула своей монеты.

- **Доли.** Внутренние, без отдельного токена и без передачи. Цена доли = деньги пула / число долей. Казино держит свои деньги через такие же доли, со сроком и выводом как у всех.
- **Расчёт раз в 24 часа** (`lp::settle`, может запустить кто угодно, новая заявка запускает просроченный расчёт сама). Сначала протокол получает 30% прибыли выше прошлого максимума цены доли, затем все заявки исполняются по одной цене. Ниже максимума протокол не получает ничего.
- **Заявки.** `request_deposit`, `request_withdraw`, потом `claim`. Одна открытая заявка на адрес, отменить нельзя. Вклад заблокирован 7 дней с момента исполнения.
- **Просадка** считается от максимума с предыдущего расчёта (окно 24–48 часов). От 3% все лимиты вдвое ниже, от 10% ставки останавливаются до `lp::resume_bets`. Вывод вкладов не останавливается никогда. Комиссия, вклады и выводы просадкой не считаются.
- **Партнёрам** платится только из доли протокола (`lp::claim_commission`). Если её не хватает, остаток ждёт. Протокол не может забрать то, что должен партнёрам. Пополнить: `lp::top_up_protocol`.
- **Публичные вклады выключены.** Вносить могут только адреса казино (`lp::set_operator`). Включает `lp::set_public_deposits(true, общий лимит)`, до проверки юристом не включать. Посторонний адрес может держать не больше 20% пула; это ограничение на адрес, а не на человека.
- **Что может админ:** флаг вкладов и общий лимит, адреса казино, абсолютный лимит ставки, снятие остановки, вывод доли протокола. Вывести деньги пула или изменить 30% он не может.
- **Обновление контракта.** Владелец `UpgradeCap` может выпустить версию с другими правилами. До реальных денег его нужно отдать под мультиподпись с задержкой.

После публикации с нуля: `pool.mjs create`, затем `pool.mjs deposit`. При переходе с v10: `pool.mjs migrate <MIST>` переносит старый банк в пул, `admin.mjs minversion <VERSION>` выключает старые версии.

## Партнёрская программа (on-chain)

Модуль `casino::affiliate`. Привязки и условия хранятся на объекте House, начисления на пуле каждой монеты (до v11 на House), так что все игры (монетка, кости, краш, слоты, покупка бонуса) учитываются автоматически.

- Ссылка партнёра: `https://rtfgx.github.io/sui-casino/?ref=<адрес>`. При первой ставке сайт добавляет в ту же транзакцию `casino::bind_referrer`; привязка навсегда, себя пригласить нельзя.
- Партнёр выбирает режим (`choose_affiliate_mode`). **Оборот** (1, по умолчанию): с каждой ставки `ставка × преимущество казино × доля`, результат ставки не важен. **RevShare** (0): доля чистого проигрыша игроков с пожизненным переносом минуса и лимитом от теоретического преимущества.
- Режим закрепляется за игроком при привязке и для него больше не меняется. Смена режима действует только на игроков, пришедших позже. Привязанные до v9 остаются на RevShare. Учёт режимов раздельный.
- Условия меняет `set_affiliate_terms` с AdminCap (`admin.mjs affterms <оборот> <revshare> <лимит>` в б.п.), только для новых ставок. По умолчанию 5000/3000/5000, в тестнете с 26.12.2026 стоит 5000/6000/8000, жёсткие максимумы 5000/7000/8000.
- В обоих режимах выплаты всегда меньше преимущества казино с оборота, поэтому самоприглашение через второй адрес не даёт играть в плюс.
- `lp::claim_commission` выводит начисленное из доли протокола в пуле, `casino::claim_commission` начисленное до v11 из старого банка. Просмотр: `lp::affiliate_stats`, `affiliate_stats_by_mode`, `affiliate_mode`, `affiliate_terms`, `referrer_of`.
- Проверка в тестнете: `deploy/aff.mjs play|stats|claim`.
