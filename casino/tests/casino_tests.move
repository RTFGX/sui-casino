#[test_only]
module casino::casino_tests;

use casino::casino::{Self, House};
use casino::star_atlas;
use sui::coin;
use sui::random::{Self, Random};
use sui::sui::SUI;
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
    while (i < 30) {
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
