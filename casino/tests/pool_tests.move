#[test_only]
module casino::pool_tests;

use casino::casino::{Self, House, AdminCap};
use casino::lp;
use casino::pool::{Self, Pool};
use sui::coin::{Self, Coin};
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::test_scenario as ts;

const ADMIN: address = @0xA;
const PLAYER: address = @0xB;
const AFF: address = @0xC;
const ALICE: address = @0xE1;
const BOB: address = @0xE2;

const DAY: u64 = 86_400_000;
const WEEK: u64 = 604_800_000;
const ONE: u64 = 1_000_000_000;

/// House, Random and a SUI pool in which the operator (ADMIN) has put
/// `bank`. A daily epoch, a 7-day lock, bets from 0.001 to 100 SUI.
public fun setup(bank: u64): ts::Scenario {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    lp::create_pool<SUI>(&cap, DAY, WEEK, 1_000_000, 100 * ONE, s.ctx());
    s.next_tx(ADMIN);
    let mut p = s.take_shared<Pool<SUI>>();
    lp::set_operator(&cap, &mut p, ADMIN, true);
    s.return_to_sender(cap);
    ts::return_shared(p);
    if (bank > 0) deposit(&mut s, ADMIN, bank);
    s
}

fun deposit(s: &mut ts::Scenario, who: address, amount: u64) {
    s.next_tx(who);
    let h = s.take_shared<House>();
    let mut p = s.take_shared<Pool<SUI>>();
    lp::request_deposit(&h, &mut p, coin::mint_for_testing<SUI>(amount, s.ctx()), s.ctx());
    ts::return_shared(h); ts::return_shared(p);
}

/// Requests `pct` percent of the depositor's shares.
fun withdraw(s: &mut ts::Scenario, who: address, pct: u128) {
    s.next_tx(who);
    let h = s.take_shared<House>();
    let mut p = s.take_shared<Pool<SUI>>();
    let (shares, _, _, _, _, _, _) = p.position(who);
    lp::request_withdraw(&h, &mut p, shares * pct / 100, s.ctx());
    ts::return_shared(h); ts::return_shared(p);
}

fun settle(s: &mut ts::Scenario) {
    s.next_tx(PLAYER);
    let h = s.take_shared<House>();
    let mut p = s.take_shared<Pool<SUI>>();
    lp::settle(&h, &mut p);
    ts::return_shared(h); ts::return_shared(p);
}

fun claim(s: &mut ts::Scenario, who: address) {
    s.next_tx(who);
    let h = s.take_shared<House>();
    let mut p = s.take_shared<Pool<SUI>>();
    lp::claim(&h, &mut p, s.ctx());
    ts::return_shared(h); ts::return_shared(p);
}

/// Claims a withdrawal and returns the amount received.
fun collect(s: &mut ts::Scenario, who: address): u64 {
    claim(s, who);
    s.next_tx(who);
    let c = s.take_from_sender<Coin<SUI>>();
    c.burn_for_testing()
}

fun wait(s: &mut ts::Scenario, ms: u64) {
    let b = s.ctx_builder().increment_clock_timestamp(ms);
    s.next_with_context(b);
}

/// Bank result without a game.
fun bank_wins(s: &mut ts::Scenario, amount: u64) {
    s.next_tx(ADMIN);
    let mut p = s.take_shared<Pool<SUI>>();
    p.win_for_testing(amount, s.ctx());
    ts::return_shared(p);
}

fun bank_loses(s: &mut ts::Scenario, amount: u64) {
    s.next_tx(ADMIN);
    let mut p = s.take_shared<Pool<SUI>>();
    p.lose_for_testing(amount);
    ts::return_shared(p);
}

fun open_to_public(s: &mut ts::Scenario, cap_total: u64) {
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut p = s.take_shared<Pool<SUI>>();
    lp::set_public_deposits(&cap, &mut p, true, cap_total);
    s.return_to_sender(cap);
    ts::return_shared(p);
}

fun value(s: &mut ts::Scenario, who: address): u64 {
    s.next_tx(who);
    let p = s.take_shared<Pool<SUI>>();
    let v = p.value_of(who);
    ts::return_shared(p);
    v
}

/// (bank, protocol)
fun money(s: &mut ts::Scenario): (u64, u64) {
    s.next_tx(ADMIN);
    let p = s.take_shared<Pool<SUI>>();
    let (bank, protocol) = (p.bank_value(), p.protocol_value());
    ts::return_shared(p);
    (bank, protocol)
}

/// Equal up to rounding (a few base units, in favour of the pool).
fun near(a: u64, b: u64): bool { a <= b && b - a <= 3 }

// === Who may deposit ===

#[test]
fun first_deposit_is_executed_at_once() {
    let mut s = setup(1000 * ONE);
    assert!(value(&mut s, ADMIN) == 1000 * ONE);
    let (bank, protocol) = money(&mut s);
    assert!(bank == 1000 * ONE && protocol == 0);
    s.end();
}

#[test, expected_failure(abort_code = 205, location = pool)]
fun public_deposits_are_closed_by_default() {
    let mut s = setup(1000 * ONE);
    deposit(&mut s, ALICE, ONE);
    abort 0
}

#[test, expected_failure(abort_code = 211, location = pool)]
fun public_deposits_stop_at_the_cap() {
    let mut s = setup(1000 * ONE);
    open_to_public(&mut s, 1100 * ONE);
    deposit(&mut s, ALICE, 101 * ONE);
    abort 0
}

#[test, expected_failure(abort_code = 212, location = pool)]
fun public_depositor_holds_a_fifth_at_most() {
    let mut s = setup(1000 * ONE);
    open_to_public(&mut s, 10_000 * ONE);
    deposit(&mut s, ALICE, 251 * ONE);
    abort 0
}

#[test, expected_failure(abort_code = 206, location = pool)]
fun dust_deposit() {
    let mut s = setup(1000 * ONE);
    deposit(&mut s, ADMIN, 99_999_999);
    abort 0
}

#[test, expected_failure(abort_code = 207, location = pool)]
fun one_request_at_a_time() {
    let mut s = setup(1000 * ONE);
    deposit(&mut s, ADMIN, ONE);
    deposit(&mut s, ADMIN, ONE);
    abort 0
}

// === Settlement ===

/// 70 / 30 above the high-water mark, nothing below it, and a recovered loss is
/// not charged again.
#[test]
fun fee_only_above_high_water_mark() {
    let mut s = setup(1000 * ONE);
    bank_wins(&mut s, 100 * ONE);
    wait(&mut s, DAY);
    settle(&mut s);
    let (bank, protocol) = money(&mut s);
    assert!(near(protocol, 30 * ONE) && bank + protocol == 1100 * ONE);

    bank_loses(&mut s, 50 * ONE);
    wait(&mut s, DAY);
    settle(&mut s);
    let (_, protocol) = money(&mut s);
    assert!(near(protocol, 30 * ONE));

    // back to the mark (1070): still nothing
    bank_wins(&mut s, 50 * ONE);
    wait(&mut s, DAY);
    settle(&mut s);
    let (_, protocol) = money(&mut s);
    assert!(near(protocol, 30 * ONE));

    // 10 above the mark: 3
    bank_wins(&mut s, 10 * ONE);
    wait(&mut s, DAY);
    settle(&mut s);
    let (bank, protocol) = money(&mut s);
    assert!(near(protocol, 33 * ONE) && bank + protocol == 1110 * ONE);
    s.end();
}

/// Profit made before a deposit is executed belongs to the earlier depositors,
/// and the fee on it is theirs too.
#[test]
fun late_depositor_gets_no_earlier_profit() {
    let mut s = setup(1000 * ONE);
    open_to_public(&mut s, 10_000 * ONE);
    deposit(&mut s, ALICE, 100 * ONE);
    // not in the bank before the settlement
    let (bank, _) = money(&mut s);
    assert!(bank == 1000 * ONE);
    bank_wins(&mut s, 200 * ONE);
    wait(&mut s, DAY);
    settle(&mut s);
    claim(&mut s, ALICE);
    assert!(near(value(&mut s, ALICE), 100 * ONE));
    assert!(value(&mut s, ADMIN) - 1140 * ONE <= 3);

    // From here on both share by size: 124 of profit on 1240, 30% fee, 7% each.
    bank_wins(&mut s, 124 * ONE);
    wait(&mut s, DAY);
    settle(&mut s);
    assert!(value(&mut s, ALICE) / 1000 == 107 * ONE / 1000 || near(value(&mut s, ALICE), 107 * ONE));
    s.end();
}

/// Losses after the request are shared: nobody leaves at the price of the request.
#[test]
fun withdrawal_is_executed_at_the_settlement_price() {
    let mut s = setup(1000 * ONE);
    open_to_public(&mut s, 10_000 * ONE);
    deposit(&mut s, ALICE, 100 * ONE);
    wait(&mut s, DAY);
    settle(&mut s);
    claim(&mut s, ALICE);
    wait(&mut s, WEEK);
    withdraw(&mut s, ALICE, 100);
    bank_loses(&mut s, 55 * ONE); // 5% of 1100
    wait(&mut s, DAY);
    assert!(near(collect(&mut s, ALICE), 95 * ONE));
    assert!(value(&mut s, ALICE) == 0);
    assert!(value(&mut s, ADMIN) - 950 * ONE <= 3);
    s.end();
}

#[test, expected_failure(abort_code = 209, location = pool)]
fun locked_for_seven_days() {
    let mut s = setup(1000 * ONE);
    wait(&mut s, WEEK - 1000);
    withdraw(&mut s, ADMIN, 100);
    abort 0
}

/// The operator leaves through the same door: lock, daily settlement, shares.
#[test]
fun operator_leaves_like_everybody() {
    let mut s = setup(1000 * ONE);
    wait(&mut s, WEEK);
    withdraw(&mut s, ADMIN, 40);
    let (bank, _) = money(&mut s);
    assert!(bank == 1000 * ONE);
    wait(&mut s, DAY);
    assert!(near(collect(&mut s, ADMIN), 400 * ONE));
    assert!(near(value(&mut s, ADMIN), 600 * ONE));
    s.end();
}

/// The pool can be emptied to the last share and started again.
#[test]
fun empty_and_refill() {
    let mut s = setup(1000 * ONE);
    open_to_public(&mut s, 10_000 * ONE);
    deposit(&mut s, ALICE, 77_777_777_777);
    bank_wins(&mut s, 3_333_333_333);
    wait(&mut s, DAY);
    settle(&mut s);
    claim(&mut s, ALICE);
    wait(&mut s, WEEK);
    withdraw(&mut s, ADMIN, 100);
    withdraw(&mut s, ALICE, 100);
    wait(&mut s, DAY);
    let a = collect(&mut s, ADMIN);
    let b = collect(&mut s, ALICE);
    let (bank, protocol) = money(&mut s);
    assert!(bank <= 3);
    assert!(near(a + b + protocol + bank, 1000 * ONE + 77_777_777_777 + 3_333_333_333));
    deposit(&mut s, ADMIN, 500 * ONE);
    wait(&mut s, DAY);
    s.next_tx(ADMIN);
    settle(&mut s);
    claim_if_waiting(&mut s, ADMIN);
    let v = value(&mut s, ADMIN);
    assert!(v <= 500 * ONE + 3 && v + 1000 >= 500 * ONE);
    s.end();
}

fun claim_if_waiting(s: &mut ts::Scenario, who: address) {
    s.next_tx(who);
    let p = s.take_shared<Pool<SUI>>();
    let (_, _, waiting, _, _, _, _) = p.position(who);
    ts::return_shared(p);
    if (waiting > 0) claim(s, who);
}

#[test, expected_failure(abort_code = 210, location = pool)]
fun settles_once_a_day() {
    let mut s = setup(1000 * ONE);
    wait(&mut s, DAY - 1000);
    settle(&mut s);
    abort 0
}

/// A late settlement does not shift the schedule, and a request made after the
/// due time waits for the next day.
#[test]
fun late_settlement() {
    let mut s = setup(1000 * ONE);
    wait(&mut s, 3 * DAY + 5000);
    deposit(&mut s, ADMIN, 100 * ONE);
    s.next_tx(ADMIN);
    let p = s.take_shared<Pool<SUI>>();
    // the pool started a few milliseconds after zero
    assert!(p.next_settle_ms() / 1000 == 4 * DAY / 1000);
    assert!(p.current_epoch() == 2 && p.bank_value() == 1000 * ONE);
    ts::return_shared(p);
    s.end();
}

/// Donating to the bank does not let the first depositor take a part of the next
/// deposit through rounding.
#[test]
fun share_price_inflation_does_not_pay() {
    let mut s = setup(100_000_000); // the smallest deposit
    open_to_public(&mut s, 100_000 * ONE);
    bank_wins(&mut s, 10_000 * ONE);
    wait(&mut s, DAY);
    deposit(&mut s, BOB, 1000 * ONE);
    wait(&mut s, DAY);
    claim(&mut s, BOB);
    let v = value(&mut s, BOB);
    assert!(v <= 1000 * ONE && 1000 * ONE - v < 1_000_000);
    s.end();
}

// === Drawdown ===

fun limits(s: &mut ts::Scenario): (u64, u64, bool) {
    s.next_tx(ADMIN);
    let p = s.take_shared<Pool<SUI>>();
    let (bet, cap) = p.limits();
    let halted = p.is_halted();
    ts::return_shared(p);
    (bet, cap, halted)
}

#[test]
fun limits_are_halved_at_three_percent() {
    let mut s = setup(10_000 * ONE);
    let (bet, cap, _) = limits(&mut s);
    assert!(bet == ONE && cap == 1000 * ONE);
    bank_loses(&mut s, 299 * ONE);
    let (bet, _, _) = limits(&mut s);
    assert!(bet == 970_100_000);
    bank_loses(&mut s, ONE);
    let (bet, cap, _) = limits(&mut s);
    assert!(bet == 485_000_000 && cap == 485 * ONE);
    // The window covers the previous day as well, then the loss is forgotten.
    wait(&mut s, DAY);
    settle(&mut s);
    let (bet, _, _) = limits(&mut s);
    assert!(bet == 485_000_000);
    wait(&mut s, DAY);
    settle(&mut s);
    let (bet, _, _) = limits(&mut s);
    assert!(bet == 970_000_000);
    s.end();
}

/// Neither the fee nor a large withdrawal counts as a drawdown.
#[test]
fun fee_and_withdrawals_are_not_a_drawdown() {
    let mut s = setup(10_000 * ONE);
    wait(&mut s, WEEK);
    bank_wins(&mut s, 5000 * ONE);
    withdraw(&mut s, ADMIN, 50);
    wait(&mut s, DAY);
    settle(&mut s);
    let (bank, _) = money(&mut s);
    let (bet, _, halted) = limits(&mut s);
    assert!(bank / ONE == 6750 && bet == bank / 10_000 && !halted);
    s.end();
}

fun flip(s: &mut ts::Scenario, who: address, stake: u64): bool {
    s.next_tx(who);
    let h = s.take_shared<House>();
    let mut p = s.take_shared<Pool<SUI>>();
    let r = s.take_shared<Random>();
    let before = p.bank_value();
    casino::coin_flip(&h, &mut p, &r, coin::mint_for_testing<SUI>(stake, s.ctx()), 0, s.ctx());
    let won = p.bank_value() < before;
    ts::return_shared(h); ts::return_shared(p); ts::return_shared(r);
    won
}

/// The first win at -10% stops the bets; lost bets on the way do not.
fun play_until_halted(s: &mut ts::Scenario) {
    bank_loses(s, 1001 * ONE);
    while (!flip(s, PLAYER, 10_000_000)) {
        let (_, _, halted) = limits(s);
        assert!(!halted);
    };
    let (_, _, halted) = limits(s);
    assert!(halted);
}

#[test, expected_failure(abort_code = 202, location = pool)]
fun bets_stop_at_ten_percent() {
    let mut s = setup(10_000 * ONE);
    play_until_halted(&mut s);
    flip(&mut s, PLAYER, 10_000_000);
    abort 0
}

#[test]
fun halt_does_not_stop_withdrawals_and_admin_resumes() {
    let mut s = setup(10_000 * ONE);
    wait(&mut s, WEEK);
    settle(&mut s);
    play_until_halted(&mut s);
    withdraw(&mut s, ADMIN, 10);
    wait(&mut s, DAY);
    assert!(collect(&mut s, ADMIN) / ONE == 899);
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut p = s.take_shared<Pool<SUI>>();
    assert!(p.is_halted());
    lp::resume_bets(&cap, &mut p);
    s.return_to_sender(cap);
    ts::return_shared(p);
    flip(&mut s, PLAYER, 10_000_000);
    let (_, _, halted) = limits(&mut s);
    assert!(!halted);
    s.end();
}

// === Bets ===

#[test, expected_failure(abort_code = 200, location = pool)]
fun bet_too_small() {
    let mut s = setup(1000 * ONE);
    flip(&mut s, PLAYER, 999_999);
    abort 0
}

#[test, expected_failure(abort_code = 201, location = pool)]
fun table_bet_over_bank_limit() {
    let mut s = setup(1000 * ONE);
    flip(&mut s, PLAYER, 100_000_001);
    abort 0
}

#[test, expected_failure(abort_code = 201, location = pool)]
fun no_bets_against_an_empty_pool() {
    let mut s = setup(0);
    flip(&mut s, PLAYER, 1_000_000);
    abort 0
}

// === Protocol money ===

fun bind(s: &mut ts::Scenario, player: address, referrer: address, mode: u8) {
    s.next_tx(referrer);
    let mut h = s.take_shared<House>();
    casino::choose_affiliate_mode(&mut h, mode, s.ctx());
    s.next_tx(player);
    casino::bind_referrer(&mut h, referrer, s.ctx());
    ts::return_shared(h);
}

/// `affiliates_owed` always equals what the affiliates can claim, in both modes,
/// through wins, losses and claims.
#[test]
fun owed_matches_claimable() {
    let mut s = setup(10_000 * ONE);
    bind(&mut s, PLAYER, AFF, 0);
    bind(&mut s, ALICE, BOB, 1);
    let mut i = 0u64;
    while (i < 60) {
        flip(&mut s, if (i % 2 == 0) PLAYER else ALICE, 500_000_000);
        s.next_tx(ADMIN);
        let mut p = s.take_shared<Pool<SUI>>();
        let (_, _, _, _, a, _) = lp::affiliate_stats(&p, AFF, 0);
        let (_, _, _, _, b, _) = lp::affiliate_stats(&p, BOB, 1);
        assert!(p.affiliates_owed() == a + b);
        if (i == 30) {
            // short of money: partly paid, the rest stays
            lp::top_up_protocol(&mut p, coin::mint_for_testing<SUI>(b / 2, s.ctx()));
            s.next_tx(BOB);
            let h = s.take_shared<House>();
            lp::claim_commission(&h, &mut p, s.ctx());
            ts::return_shared(h);
            let (_, _, _, _, left, paid) = lp::affiliate_stats(&p, BOB, 1);
            assert!(paid == b / 2 && left == b - b / 2 && p.protocol_value() == 0);
        };
        ts::return_shared(p);
        i = i + 1;
    };
    s.end();
}

#[test]
fun protocol_takes_its_fee() {
    let mut s = setup(1000 * ONE);
    bank_wins(&mut s, 100 * ONE);
    wait(&mut s, DAY);
    settle(&mut s);
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut p = s.take_shared<Pool<SUI>>();
    let bank = p.bank_value();
    let all = p.protocol_value();
    lp::take_protocol_fees(&cap, &mut p, all, s.ctx()).burn_for_testing();
    assert!(p.bank_value() == bank && p.protocol_value() == 0);
    s.return_to_sender(cap);
    ts::return_shared(p);
    s.end();
}

/// The admin cannot take more than the fees, so never the depositors' money.
#[test, expected_failure(abort_code = 213, location = pool)]
fun admin_cannot_touch_the_bank() {
    let mut s = setup(1000 * ONE);
    let cap = s.take_from_address<AdminCap>(ADMIN);
    s.next_tx(ADMIN);
    let mut p = s.take_shared<Pool<SUI>>();
    lp::take_protocol_fees(&cap, &mut p, 1, s.ctx()).burn_for_testing();
    abort 0
}

#[test, expected_failure(abort_code = 213, location = pool)]
fun admin_cannot_take_what_affiliates_earned() {
    let mut s = setup(10_000 * ONE);
    bind(&mut s, PLAYER, AFF, 1);
    flip(&mut s, PLAYER, ONE / 2); // 0.005 SUI owed
    s.next_tx(ADMIN);
    let cap = s.take_from_sender<AdminCap>();
    let mut p = s.take_shared<Pool<SUI>>();
    lp::top_up_protocol(&mut p, coin::mint_for_testing<SUI>(ONE, s.ctx()));
    lp::take_protocol_fees(&cap, &mut p, 995_000_001, s.ctx()).burn_for_testing();
    abort 0
}
