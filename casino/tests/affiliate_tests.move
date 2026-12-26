#[test_only]
module casino::affiliate_tests;

use casino::casino::{Self, House};
use casino::prism;
use casino::affiliate;
use sui::coin::{Self, Coin};
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::test_scenario as ts;

const ADMIN: address = @0xA;
const PLAYER: address = @0xB;
const AFF: address = @0xC;
const OTHER: address = @0xD;

fun setup(): ts::Scenario {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    let mut h = s.take_shared<House>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
    ts::return_shared(h);
    s
}

#[test]
fun revshare_books_every_game_and_pays() {
    let mut s = setup();
    s.next_tx(PLAYER);
    {
        let mut h = s.take_shared<House>();
        casino::bind_referrer(&mut h, AFF, s.ctx());
        assert!(casino::referrer_of(&h, PLAYER) == option::some(AFF));
        ts::return_shared(h);
    };
    // an unreferred player does not count
    s.next_tx(OTHER);
    {
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        casino::dice(&mut h, &r, coin::mint_for_testing<SUI>(100_000_000, s.ctx()), 50, s.ctx());
        ts::return_shared(h); ts::return_shared(r);
    };
    let mut i = 0u64;
    while (i < 60) {
        s.next_tx(PLAYER);
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        let b = coin::mint_for_testing<SUI>(100_000_000, s.ctx());
        if (i % 4 == 0) casino::coin_flip(&mut h, &r, b, 1, s.ctx())
        else if (i % 4 == 1) casino::dice(&mut h, &r, b, 30, s.ctx())
        else if (i % 4 == 2) casino::crash(&mut h, &r, b, 300, s.ctx())
        else prism::spin(&mut h, &r, b, s.ctx());
        ts::return_shared(h); ts::return_shared(r);
        i = i + 1;
    };
    // count what the player actually received
    s.next_tx(PLAYER);
    let mut won = 0;
    let ids = ts::ids_for_sender<Coin<SUI>>(&s);
    let mut k = 0;
    while (k < ids.length()) {
        let c = s.take_from_sender_by_id<Coin<SUI>>(ids[k]);
        won = won + c.value();
        s.return_to_sender(c);
        k = k + 1;
    };
    s.next_tx(AFF);
    let mut h = s.take_shared<House>();
    let (players, bets, wagered, won_by, claimable, claimed) = casino::affiliate_stats(&h, AFF);
    assert!(players == 1 && bets == 60 && wagered == 6_000_000_000 && claimed == 0);
    assert!(won_by == won);
    let expected = if (wagered > won) (wagered - won) * 3000 / 10000 else 0;
    assert!(claimable == expected);
    if (claimable > 0) {
        casino::claim_commission(&mut h, s.ctx());
        let (_, _, _, _, c2, cl2) = casino::affiliate_stats(&h, AFF);
        assert!(c2 == 0 && cl2 == claimable);
        ts::return_shared(h);
        s.next_tx(AFF);
        let c = s.take_from_sender<Coin<SUI>>();
        assert!(c.value() == claimable);
        s.return_to_sender(c);
    } else ts::return_shared(h);
    s.end();
}

#[test, expected_failure(abort_code = 100, location = affiliate)]
fun no_self_referral() {
    let mut s = setup();
    s.next_tx(PLAYER);
    let mut h = s.take_shared<House>();
    casino::bind_referrer(&mut h, PLAYER, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = 101, location = affiliate)]
fun bound_once() {
    let mut s = setup();
    s.next_tx(PLAYER);
    let mut h = s.take_shared<House>();
    casino::bind_referrer(&mut h, AFF, s.ctx());
    casino::bind_referrer(&mut h, OTHER, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = 102, location = affiliate)]
fun nothing_to_claim() {
    let mut s = setup();
    s.next_tx(AFF);
    let mut h = s.take_shared<House>();
    casino::claim_commission(&mut h, s.ctx());
    abort 0
}
