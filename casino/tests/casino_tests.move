#[test_only]
module casino::casino_tests;

use casino::casino::{Self, House};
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
