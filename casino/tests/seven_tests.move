/// The seven slots of v12. `dump_*` print rounds for tools/slots/seven/check.mjs,
/// which replays them in the simulator and in the code of the site.
#[test_only]
module casino::seven_tests;

use casino::casino::{Self, House};
use casino::pool::{Self, Pool};
use casino::pool_tests::setup;
use casino::slot_kit::{Self, SlotRound};
use casino::{pearl, honey, fjord, caravan, gelato, cats, tea};
use std::unit_test::assert_eq;
use sui::coin;
use sui::event;
use sui::random::{Self, Random, RandomGenerator};
use sui::sui::SUI;
use sui::test_scenario as ts;

const PLAYER: address = @0xB;

/// `game` is the number of the test in the list of check.mjs.
public struct Dump has drop { game: u64, units: u64, free: u64, cells: vector<u8> }

macro fun dump($game: u64, $seed: vector<u8>, $rounds: u64, $buy: bool, $play: |&mut RandomGenerator, bool, &mut vector<u8>| -> (u64, u64)) {
    let mut g = random::new_generator_from_seed_for_testing($seed);
    let rounds: u64 = $rounds;
    rounds.do!(|_| {
        let mut cells = vector[];
        let (units, free) = $play(&mut g, $buy, &mut cells);
        std::debug::print(&Dump { game: $game, units, free, cells });
    });
}

#[test] fun dump_pearl() { dump!(0, b"pearl", 1500, false, |g, b, c| pearl::play_for_testing(g, b, c)); }
#[test] fun dump_pearl_buy() { dump!(1, b"pearl buy", 60, true, |g, b, c| pearl::play_for_testing(g, b, c)); }
// Three parts, one would run out of the gas the test runner allows.
#[test] fun dump_honey_1() { dump!(2, b"honey 1", 400, false, |g, b, c| honey::play_for_testing(g, b, c)); }
#[test] fun dump_honey_2() { dump!(2, b"honey 2", 400, false, |g, b, c| honey::play_for_testing(g, b, c)); }
#[test] fun dump_honey_3() { dump!(2, b"honey 3", 400, false, |g, b, c| honey::play_for_testing(g, b, c)); }
#[test] fun dump_honey_buy() { dump!(3, b"honey buy", 40, true, |g, b, c| honey::play_for_testing(g, b, c)); }
#[test] fun dump_fjord() { dump!(4, b"fjord", 600, false, |g, b, c| fjord::play_for_testing(g, b, c)); }
#[test] fun dump_fjord_buy() { dump!(5, b"fjord buy", 40, true, |g, b, c| fjord::play_for_testing(g, b, c)); }
#[test] fun dump_caravan() { dump!(6, b"caravan", 2000, false, |g, b, c| caravan::play_for_testing(g, b, c)); }
#[test] fun dump_gelato() { dump!(7, b"gelato", 600, false, |g, b, c| gelato::play_for_testing(g, b, c)); }
#[test] fun dump_gelato_buy() { dump!(8, b"gelato buy", 40, true, |g, b, c| gelato::play_for_testing(g, b, c)); }
#[test] fun dump_cats() { dump!(9, b"cats", 1500, false, |g, b, c| cats::play_for_testing(g, b, c)); }
#[test] fun dump_cats_buy() { dump!(10, b"cats buy", 60, true, |g, b, c| cats::play_for_testing(g, b, c)); }
#[test] fun dump_tea() { dump!(11, b"tea", 600, false, |g, b, c| tea::play_for_testing(g, b, c)); }
#[test] fun dump_tea_buy() { dump!(12, b"tea buy", 40, true, |g, b, c| tea::play_for_testing(g, b, c)); }

macro fun once($bank: u64, $f: |&House, &mut Pool<SUI>, &Random, &mut TxContext|) {
    let mut s = setup($bank);
    s.next_tx(PLAYER);
    let h = s.take_shared<House>();
    let mut p = s.take_shared<Pool<SUI>>();
    let r = s.take_shared<Random>();
    $f(&h, &mut p, &r, s.ctx());
    ts::return_shared(h); ts::return_shared(p); ts::return_shared(r);
    s.end();
}

fun sui(amount: u64, ctx: &mut TxContext): coin::Coin<SUI> { coin::mint_for_testing<SUI>(amount, ctx) }

/// Every slot takes a bet at the limit of the pool and emits one round.
#[test]
fun all_play() {
    once!(100_000_000_000, |h, p, r, ctx| {
        let bet = 10_000_000;
        pearl::spin(h, p, r, sui(bet, ctx), ctx);
        honey::spin(h, p, r, sui(bet, ctx), ctx);
        fjord::spin(h, p, r, sui(bet, ctx), ctx);
        caravan::spin(h, p, r, sui(bet, ctx), ctx);
        gelato::spin(h, p, r, sui(bet, ctx), ctx);
        cats::spin(h, p, r, sui(bet, ctx), ctx);
        tea::spin(h, p, r, sui(bet, ctx), ctx);
        assert_eq!(event::events_by_type<SlotRound>().length(), 7);
    });
}

/// Every bonus costs 100 bets and has free spins.
#[test]
fun all_buy() {
    once!(1_000_000_000_000, |h, p, r, ctx| {
        let (bet, price) = (10_000_000, 1_000_000_000);
        pearl::buy_bonus(h, p, r, sui(price, ctx), bet, ctx);
        honey::buy_bonus(h, p, r, sui(price, ctx), bet, ctx);
        fjord::buy_bonus(h, p, r, sui(price, ctx), bet, ctx);
        gelato::buy_bonus(h, p, r, sui(price, ctx), bet, ctx);
        cats::buy_bonus(h, p, r, sui(price, ctx), bet, ctx);
        tea::buy_bonus(h, p, r, sui(price, ctx), bet, ctx);
        let events = event::events_by_type<SlotRound>();
        assert_eq!(events.length(), 6);
        events.do_ref!(|e| { let (_, free, _) = slot_kit::round_for_testing(e); assert!(free >= 9); });
    });
}

#[test, expected_failure(abort_code = 10, location = slot_kit)]
fun buy_wrong_price() {
    once!(1_000_000_000_000, |h, p, r, ctx| honey::buy_bonus(h, p, r, sui(999_999_999, ctx), 10_000_000, ctx));
}

#[test, expected_failure(abort_code = 201, location = pool)]
fun bet_over_limit() {
    once!(100_000_000_000, |h, p, r, ctx| tea::spin(h, p, r, sui(10_000_001, ctx), ctx));
}

/// The price of a bonus is 100 bets, so the base bet is what the limit applies to.
#[test, expected_failure(abort_code = 201, location = pool)]
fun buy_over_limit() {
    once!(99_000_000_000, |h, p, r, ctx| cats::buy_bonus(h, p, r, sui(1_000_000_000, ctx), 10_000_000, ctx));
}

/// A win above 10% of the pool is cut to it.
#[test]
fun win_is_capped_by_pool() {
    once!(100_000_000_000, |h, p, r, ctx| {
        let before = p.bank_value();
        let round = slot_kit::open_buy(h, p, sui(1_000_000_000, ctx), 10_000_000, 0);
        slot_kit::close(h, p, round, 99, 10_000_000, 1_000_000_000, vector[], 1, 700_000, ctx);
        // 7000x is over the largest win (5000x = 50 SUI) and that is over 10% of the bank
        assert_eq!(before + 1_000_000_000 - p.bank_value(), before / 10);
    });
}

#[test, expected_failure(abort_code = 1, location = casino)]
fun paused_stops_them() {
    let mut s = setup(1_000_000_000_000);
    s.next_tx(@0xA);
    let mut h = s.take_shared<House>();
    let cap = s.take_from_sender<casino::AdminCap>();
    casino::set_paused(&cap, &mut h, true);
    let mut p = s.take_shared<Pool<SUI>>();
    let r = s.take_shared<Random>();
    let c = sui(10_000_000, s.ctx());
    pearl::spin(&h, &mut p, &r, c, s.ctx());
    abort 0
}
