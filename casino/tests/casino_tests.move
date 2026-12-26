#[test_only]
module casino::casino_tests;

use casino::casino::{Self, House, AdminCap};
use casino::star_atlas;
use casino::prism;
use casino::oracle;
use sui::coin;
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::event;
use sui::test_scenario as ts;

const ADMIN: address = @0xA;
const PLAYER: address = @0xB;

#[test]
fun play_many() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    {
        let mut h = s.take_shared<House>();
        casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
        ts::return_shared(h);
    };
    let mut i = 0u64;
    while (i < 5) {
        s.next_tx(PLAYER);
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        let b = coin::mint_for_testing<SUI>(100_000_000, s.ctx());
        if (i % 3 == 0) casino::coin_flip(&mut h, &r, b, 1, s.ctx())
        else if (i % 3 == 1) casino::dice(&mut h, &r, b, 49, s.ctx())
        else casino::crash(&mut h, &r, b, 200, s.ctx());
        ts::return_shared(h);
        ts::return_shared(r);
        i = i + 1;
    };
    s.end();
}

#[test, expected_failure(abort_code = 3, location = casino)]
fun too_large() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(PLAYER);
    let mut h = s.take_shared<House>();
    let r = s.take_shared<Random>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
    casino::coin_flip(&mut h, &r, coin::mint_for_testing<SUI>(5_000_000_000, s.ctx()), 0, s.ctx());
    abort 0
}

#[test]
fun atlas_many() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    {
        let mut h = s.take_shared<House>();
        casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
        ts::return_shared(h);
    };
    let mut i = 0u64;
    while (i < 200) {
        s.next_tx(PLAYER);
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        star_atlas::spin(&mut h, &r, coin::mint_for_testing<SUI>(10_000_000, s.ctx()), s.ctx());
        ts::return_shared(h);
        ts::return_shared(r);
        i = i + 1;
    };
    s.end();
}

fun check(stops: vector<u8>, special: u8, units: u64, books: u64) {
    let (w, b) = star_atlas::eval_for_testing(stops, special);
    assert!(w == units, 100);
    assert!(b == books, 101);
}

/// Move evaluation must match the simulator (tools/slots/book.mjs) exactly.
#[test]
fun atlas_eval() {
    check(vector[8,18,0,22,22], 255, 0, 1);
    check(vector[18,10,20,14,8], 5, 0, 0);
    check(vector[34,12,20,20,18], 3, 0, 0);
    check(vector[28,36,32,24,32], 4, 0, 0);
    check(vector[14,34,8,14,26], 255, 0, 0);
    check(vector[2,32,0,28,6], 2, 5, 1);
    check(vector[6,8,4,20,2], 1, 45, 1);
    check(vector[10,0,4,16,18], 8, 100, 0);
    check(vector[20,6,22,34,36], 255, 105, 0);
    check(vector[26,2,2,36,28], 3, 55, 1);
    check(vector[36,18,2,0,0], 2, 0, 0);
    check(vector[26,14,30,30,4], 8, 0, 1);
    check(vector[18,6,36,34,12], 255, 0, 0);
    check(vector[22,2,14,0,18], 6, 10, 1);
    check(vector[20,24,29,8,32], 6, 0, 1);
    check(vector[0,6,28,22,16], 3, 55, 0);
    check(vector[12,6,20,16,30], 255, 0, 0);
    check(vector[0,24,18,16,4], 5, 50, 1);
    check(vector[0,24,5,30,36], 4, 50, 0);
    check(vector[16,6,6,20,20], 3, 0, 0);
    check(vector[10,6,10,6,14], 255, 10, 1);
    check(vector[20,30,0,20,14], 0, 55, 1);
    check(vector[18,14,16,28,2], 2, 10, 0);
    check(vector[24,30,6,20,4], 5, 0, 1);
    check(vector[6,28,12,12,28], 255, 0, 1);
    check(vector[16,16,26,6,26], 0, 0, 1);
    check(vector[32,12,24,12,36], 7, 0, 0);
    check(vector[4,28,34,28,0], 0, 0, 0);
    check(vector[26,30,24,12,30], 255, 0, 0);
    check(vector[8,32,34,2,34], 4, 0, 0);
    check(vector[32,34,18,6,24], 7, 0, 1);
    check(vector[32,30,6,2,26], 5, 0, 0);
    check(vector[26,28,4,26,16], 255, 0, 0);
    check(vector[16,32,10,8,28], 5, 50, 1);
    check(vector[26,0,24,10,2], 0, 0, 0);
    check(vector[30,28,10,6,32], 1, 25, 1);
    check(vector[10,28,26,29,8], 255, 0, 0);
    check(vector[12,24,18,8,4], 1, 0, 2);
    check(vector[20,34,36,6,12], 7, 5, 1);
    check(vector[18,36,26,0,28], 1, 50, 0);

}

fun pcheck(stops: vector<u8>, held: u64, units: u64, wild: u64) {
    let (w, m) = prism::eval_for_testing(stops, held);
    assert!(w == units, 200);
    assert!(m == wild, 201);
}

/// Move evaluation must match the site (web/src/slots/prismMath.ts) exactly.
#[test]
fun prism_eval() {
    pcheck(vector[17,49,13,87,3], 6, 124, 6);
    pcheck(vector[10,76,70,68,18], 0, 0, 0);
    pcheck(vector[26,47,60,7,17], 0, 0, 0);
    pcheck(vector[28,14,92,21,8], 4, 0, 4);
    pcheck(vector[8,6,32,13,10], 0, 5, 2);
    pcheck(vector[23,30,16,65,12], 0, 0, 0);
    pcheck(vector[27,36,1,8,23], 4, 10, 4);
    pcheck(vector[8,84,14,4,2], 0, 0, 0);
    pcheck(vector[19,85,5,76,27], 0, 0, 0);
    pcheck(vector[20,11,47,32,10], 6, 94, 6);
    pcheck(vector[13,13,86,89,8], 0, 0, 0);
    pcheck(vector[9,23,29,6,7], 0, 8, 0);
    pcheck(vector[0,53,0,2,29], 4, 120, 12);
    pcheck(vector[2,78,94,43,1], 0, 0, 0);
    pcheck(vector[28,38,3,15,8], 0, 5, 0);
    pcheck(vector[7,90,52,25,16], 0, 10, 0);
    pcheck(vector[19,42,52,17,15], 0, 10, 0);
    pcheck(vector[13,2,32,45,8], 0, 0, 0);
    pcheck(vector[27,5,62,28,25], 0, 10, 2);
    pcheck(vector[1,59,93,63,20], 0, 10, 0);
    pcheck(vector[21,98,72,64,11], 0, 0, 0);
    pcheck(vector[13,98,85,46,17], 4, 5, 4);
    pcheck(vector[18,93,85,14,1], 0, 7, 0);
    pcheck(vector[15,65,88,84,21], 0, 20, 0);
    pcheck(vector[1,89,38,5,8], 6, 174, 6);
    pcheck(vector[30,29,61,89,16], 0, 0, 0);
    pcheck(vector[21,94,78,2,28], 0, 10, 8);
    pcheck(vector[4,96,1,11,2], 0, 0, 4);
    pcheck(vector[4,100,85,13,11], 0, 0, 0);
    pcheck(vector[16,5,66,95,22], 0, 10, 2);
    pcheck(vector[7,55,97,95,7], 6, 127, 6);
    pcheck(vector[25,100,66,56,28], 0, 0, 0);
    pcheck(vector[26,41,70,61,15], 0, 0, 0);
    pcheck(vector[15,84,72,62,4], 4, 33, 4);
    pcheck(vector[12,19,94,32,27], 0, 0, 0);
    pcheck(vector[10,54,29,98,24], 0, 0, 0);
    pcheck(vector[23,13,0,28,22], 0, 14, 4);
    pcheck(vector[16,10,69,12,29], 0, 0, 0);
    pcheck(vector[0,77,69,18,13], 0, 0, 0);
    pcheck(vector[24,69,43,93,8], 0, 10, 0);
}

#[test]
fun prism_many() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    {
        let mut h = s.take_shared<House>();
        casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
        ts::return_shared(h);
    };
    let mut i = 0u64;
    while (i < 200) {
        s.next_tx(PLAYER);
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        prism::spin(&mut h, &r, coin::mint_for_testing<SUI>(10_000_000, s.ctx()), s.ctx());
        ts::return_shared(h);
        ts::return_shared(r);
        i = i + 1;
    };
    s.end();
}

#[test]
fun oracle_many() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    {
        let mut h = s.take_shared<House>();
        casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
        ts::return_shared(h);
    };
    let mut i = 0u64;
    while (i < 30) {
        s.next_tx(PLAYER);
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        oracle::spin(&mut h, &r, coin::mint_for_testing<SUI>(10_000_000, s.ctx()), s.ctx());
        ts::return_shared(h);
        ts::return_shared(r);
        i = i + 1;
    };
    s.end();
}

#[test]
fun atlas_buy() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    {
        let mut h = s.take_shared<House>();
        casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
        ts::return_shared(h);
    };
    let mut i = 0u64;
    while (i < 40) {
        s.next_tx(PLAYER);
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        star_atlas::buy_bonus(&mut h, &r, coin::mint_for_testing<SUI>(1_000_000_000, s.ctx()), 10_000_000, s.ctx());
        // a bought bonus: 15 spins (+10 per retrigger), never the ace or the owl
        let events = event::events_by_type<star_atlas::AtlasSpin>();
        let (special, spins) = star_atlas::bonus_for_testing(&events[0]);
        assert!(special < 9 && special != 4 && special != 7);
        assert!(spins == 15 || spins == 25 || spins == 35 || spins == 45);
        ts::return_shared(h);
        ts::return_shared(r);
        i = i + 1;
    };
    s.end();
}

#[test, expected_failure(abort_code = 10, location = star_atlas)]
fun atlas_buy_wrong_price() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(PLAYER);
    let mut h = s.take_shared<House>();
    let r = s.take_shared<Random>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
    star_atlas::buy_bonus(&mut h, &r, coin::mint_for_testing<SUI>(575_000_000, s.ctx()), 10_000_000, s.ctx());
    abort 0
}

/// 10% of the bank must cover 10 prices: 99 SUI is not enough for a 1 SUI bonus.
#[test, expected_failure(abort_code = 6, location = casino)]
fun atlas_buy_small_bank() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(PLAYER);
    let mut h = s.take_shared<House>();
    let r = s.take_shared<Random>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(99_000_000_000, s.ctx()), s.ctx());
    star_atlas::buy_bonus(&mut h, &r, coin::mint_for_testing<SUI>(1_000_000_000, s.ctx()), 10_000_000, s.ctx());
    abort 0
}

/// A slot bet is at most bank / 10000: 0.02 SUI at a 200 SUI bank.
#[test]
fun slot_bet_at_bank_limit() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(PLAYER);
    let mut h = s.take_shared<House>();
    let r = s.take_shared<Random>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(200_000_000_000, s.ctx()), s.ctx());
    star_atlas::spin(&mut h, &r, coin::mint_for_testing<SUI>(20_000_000, s.ctx()), s.ctx());
    ts::return_shared(h); ts::return_shared(r);
    s.end();
}

#[test, expected_failure(abort_code = 6, location = casino)]
fun slot_bet_over_bank_limit() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(PLAYER);
    let mut h = s.take_shared<House>();
    let r = s.take_shared<Random>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(200_000_000_000, s.ctx()), s.ctx());
    star_atlas::spin(&mut h, &r, coin::mint_for_testing<SUI>(20_000_001, s.ctx()), s.ctx());
    abort 0
}

/// Switching off old versions must not stop the current one.
#[test]
fun min_version_keeps_current_version_running() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    let mut h = s.take_shared<House>();
    let r = s.take_shared<Random>();
    let cap = s.take_from_sender<AdminCap>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
    casino::set_min_version(&cap, &mut h, 9);
    assert!(casino::min_version(&h) == 9 && !casino::is_paused(&h));
    casino::coin_flip(&mut h, &r, coin::mint_for_testing<SUI>(100_000_000, s.ctx()), 0, s.ctx());
    casino::set_paused(&cap, &mut h, true);
    assert!(casino::is_paused(&h));
    casino::set_paused(&cap, &mut h, false);
    prism::spin(&mut h, &r, coin::mint_for_testing<SUI>(10_000_000, s.ctx()), s.ctx());
    s.return_to_sender(cap);
    ts::return_shared(h); ts::return_shared(r);
    s.end();
}

#[test, expected_failure(abort_code = 1, location = casino)]
fun paused_stops_slots() {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    let mut h = s.take_shared<House>();
    let r = s.take_shared<Random>();
    let cap = s.take_from_sender<AdminCap>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
    casino::set_paused(&cap, &mut h, true);
    oracle::spin(&mut h, &r, coin::mint_for_testing<SUI>(10_000_000, s.ctx()), s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = 8, location = casino)]
fun min_version_cannot_be_lowered() {
    let mut s = ts::begin(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    let mut h = s.take_shared<House>();
    let cap = s.take_from_sender<AdminCap>();
    casino::set_min_version(&cap, &mut h, 9);
    casino::set_min_version(&cap, &mut h, 8);
    abort 0
}
