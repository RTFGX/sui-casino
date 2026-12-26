# Sui Casino (testnet)

Simple casino games that run fully on-chain on **Sui testnet**, with randomness from Sui's native `0x8::random`.

- **Coin flip**: pick heads or tails, pays 1.96×.
- **Dice**: roll 1–100, win if roll ≤ target (1–95), pays 98 / target.
- **Crash (instant)**: pick a cash-out multiplier 1.01×–100×; a crash point is drawn, win if it is ≥ your target.

House edge is 2% on every game. Each bet is placed and settled in one transaction.

## Live deployment (testnet)

| Object | ID |
| --- | --- |
| Package | `0x3bc2d2f9be4ad2be8cb72e5c31a127d452bbb4756ba95995c10a7361f3ea4820` |
| House (shared, bankroll) | `0xcb79f556c5cdc94a229204a30d6055f8463282295a620434464f8bf1e4ea4a72` |
| AdminCap | `0x63e5ec57d994989a0bf99a76edd05899c982831be812ef78fa297dc705875ff9` |

## Layout

- `casino/` – Move package (`sources/casino.move`, unit tests in `tests/`). `sui move test` runs them.
- `web/` – React + Vite site using `@mysten/dapp-kit-react` (Slush wallet or a burner wallet). Talks to the public testnet fullnode over gRPC-web; no own node or backend.
- `deploy/` – Node scripts used to publish the package and manage the house (`admin.mjs fund|maxbet|flip|dice|crash`). They read the key from `~/.sui/sui_config/sui.keystore`.
- `tools/faucet.py` – requests testnet SUI through the faucet's v3 proof-of-work API.
- `.github/workflows/pages.yml` – builds `web/` and publishes it to GitHub Pages on every push to `main`.

## Safety rules in the contract

- Random functions are private `entry` functions, so other contracts cannot wrap them and revert bad outcomes.
- The losing path never uses more gas or creates more objects than the winning path, so a gas-budget trick cannot cancel only losses. Re-check this after any change to a game.
- Affiliate commission is always below the house edge of the referred turnover, so self-referral through spare addresses cannot turn the odds.
- Old package versions stay callable for ever on Sui. After an upgrade run `admin.mjs minversion <VERSION>` to switch them off. For v1-v7 this uses the old `House.paused` flag; the current pause flag is a dynamic field (`is_paused`).
- Max profit per bet is 5% of the bank; max bet and pause are set with the `AdminCap`.

Testnet only. Not audited.

## Партнёрская программа (on-chain)

Модуль `casino::affiliate`, учёт хранится динамическими полями на объекте House, так что все игры (монетка, кости, краш, слоты, покупка бонуса) учитываются автоматически.

- Ссылка партнёра: `https://rtfgx.github.io/sui-casino/?ref=<адрес>`. При первой ставке сайт добавляет в ту же транзакцию `casino::bind_referrer`; привязка навсегда, себя пригласить нельзя.
- Партнёр выбирает режим (`choose_affiliate_mode`). **Оборот** (1, по умолчанию): с каждой ставки `ставка × преимущество казино × доля`, результат ставки не важен. **RevShare** (0): доля чистого проигрыша игроков с пожизненным переносом минуса и лимитом от теоретического преимущества.
- Режим закрепляется за игроком при привязке и для него больше не меняется. Смена режима действует только на игроков, пришедших позже. Привязанные до v9 остаются на RevShare. Учёт режимов раздельный.
- Условия меняет `set_affiliate_terms` с AdminCap (`admin.mjs affterms <оборот> <revshare> <лимит>` в б.п.), только для новых ставок. По умолчанию 5000/3000/5000, в тестнете с 26.12.2026 стоит 5000/6000/8000, жёсткие максимумы 5000/7000/8000.
- В обоих режимах выплаты всегда меньше преимущества казино с оборота, поэтому самоприглашение через второй адрес не даёт играть в плюс.
- `claim_commission` выводит начисленное из банка казино. Просмотр: `affiliate_stats`, `affiliate_stats_by_mode`, `affiliate_mode`, `affiliate_terms`, `referrer_of`.
- Проверка в тестнете: `deploy/aff.mjs play|stats|claim`.
