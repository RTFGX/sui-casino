/// Affiliate program (revenue share), fully on-chain.
///
/// A player is bound once and for ever to the address that referred them
/// (the `?ref=<address>` link on the site). From then on every bet of that
/// player is booked to the referrer's ledger: the stake counts for the
/// referrer, the player's wins count against. The referrer earns `bps` of
/// the house net result (net gaming revenue) of their players, with lifetime
/// negative carry-over: if referred players win, the commission goes negative
/// and has to be won back before anything is claimable. The referrer claims
/// the commission from the house bank at any time.
///
/// Everything is stored as dynamic fields on the shared House object, so the
/// existing game entry points keep their signatures and every game (table
/// games, slots, bonus buy) is covered automatically. This module only keeps
/// the books on House's UID; the public entry points (bind, claim, views)
/// are in `casino::casino`, which owns the bank.
module casino::affiliate;

use sui::dynamic_field as df;
use sui::event;

const ESelfReferral: u64 = 100;
const EAlreadyBound: u64 = 101;
const ENothingToClaim: u64 = 102;
const EBadShare: u64 = 103;

/// Default revenue share: 30% of net gaming revenue.
const DEFAULT_BPS: u64 = 3000;
/// The share can never be set above 50%.
const MAX_BPS: u64 = 5000;
const BPS: u128 = 10_000;

/// Dynamic field keys on House.
public struct ConfigKey has copy, drop, store {}
public struct RefKey has copy, drop, store { player: address }
public struct LedgerKey has copy, drop, store { referrer: address }

public struct Config has store, drop { bps: u64 }

/// One referrer's account. Commission is kept as two growing counters in
/// MIST x bps (no signed integers in Move): accrued = (plus - minus) / 10000.
public struct Ledger has store, drop {
    players: u64,
    bets: u64,
    wagered: u64,
    won_by_players: u64,
    plus: u128,
    minus: u128,
    claimed: u64,
}

public struct ReferrerBound has copy, drop { player: address, referrer: address }
public struct CommissionClaimed has copy, drop { referrer: address, amount: u64 }
public struct ShareChanged has copy, drop { bps: u64 }

// === Player side ===

public(package) fun bind(uid: &mut UID, player: address, referrer: address) {
    assert!(player != referrer, ESelfReferral);
    assert!(!df::exists(uid, RefKey { player }), EAlreadyBound);
    df::add(uid, RefKey { player }, referrer);
    if (!df::exists(uid, LedgerKey { referrer })) {
        df::add(uid, LedgerKey { referrer }, new_ledger());
    };
    let l: &mut Ledger = df::borrow_mut(uid, LedgerKey { referrer });
    l.players = l.players + 1;
    event::emit(ReferrerBound { player, referrer });
}

// === Referrer side ===

/// Marks the claimable commission of `referrer` as claimed and returns it;
/// the caller pays it from the bank.
public(package) fun take_claimable(uid: &mut UID, referrer: address): u64 {
    let amount = claimable(uid, referrer);
    assert!(amount > 0, ENothingToClaim);
    let l: &mut Ledger = df::borrow_mut(uid, LedgerKey { referrer });
    l.claimed = l.claimed + amount;
    event::emit(CommissionClaimed { referrer, amount });
    amount
}

// === Admin ===

public(package) fun set_share(uid: &mut UID, bps: u64) {
    assert!(bps <= MAX_BPS, EBadShare);
    if (df::exists(uid, ConfigKey {})) {
        let c: &mut Config = df::borrow_mut(uid, ConfigKey {});
        c.bps = bps;
    } else {
        df::add(uid, ConfigKey {}, Config { bps });
    };
    event::emit(ShareChanged { bps });
}

// === Views ===

public(package) fun share_bps(uid: &UID): u64 {
    if (df::exists(uid, ConfigKey {})) {
        let c: &Config = df::borrow(uid, ConfigKey {});
        c.bps
    } else DEFAULT_BPS
}

public(package) fun referrer_of(uid: &UID, player: address): Option<address> {
    if (df::exists(uid, RefKey { player })) option::some(*df::borrow(uid, RefKey { player }))
    else option::none()
}

/// (players, bets, wagered, won_by_players, claimable, claimed)
public(package) fun stats(uid: &UID, referrer: address): (u64, u64, u64, u64, u64, u64) {
    if (!df::exists(uid, LedgerKey { referrer })) return (0, 0, 0, 0, 0, 0);
    let l: &Ledger = df::borrow(uid, LedgerKey { referrer });
    (l.players, l.bets, l.wagered, l.won_by_players, claimable_of(l), l.claimed)
}

public(package) fun claimable(uid: &UID, referrer: address): u64 {
    if (!df::exists(uid, LedgerKey { referrer })) return 0;
    claimable_of(df::borrow(uid, LedgerKey { referrer }))
}

// === Hook called by the games ===

/// Books a bet: `stake` taken into the bank, `payout` paid back to `player`.
/// Does nothing for players without a referrer.
public(package) fun record(uid: &mut UID, player: address, stake: u64, payout: u64) {
    if (!df::exists(uid, RefKey { player })) return;
    let bps = share_bps(uid) as u128;
    let referrer: address = *df::borrow(uid, RefKey { player });
    let l: &mut Ledger = df::borrow_mut(uid, LedgerKey { referrer });
    if (stake > 0) {
        l.bets = l.bets + 1;
        l.wagered = l.wagered + stake;
        l.plus = l.plus + (stake as u128) * bps;
    };
    if (payout > 0) {
        l.won_by_players = l.won_by_players + payout;
        l.minus = l.minus + (payout as u128) * bps;
    };
}

fun claimable_of(l: &Ledger): u64 {
    if (l.plus <= l.minus) return 0;
    let accrued = ((l.plus - l.minus) / BPS) as u64;
    if (accrued <= l.claimed) 0 else accrued - l.claimed
}

fun new_ledger(): Ledger {
    Ledger { players: 0, bets: 0, wagered: 0, won_by_players: 0, plus: 0, minus: 0, claimed: 0 }
}
