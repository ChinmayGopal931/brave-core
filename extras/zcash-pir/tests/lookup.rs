// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use std::{
    process::{Command, Stdio},
    time::{SystemTime, UNIX_EPOCH},
};

use zakura_pir_client::status::{Error, Manifest, PROTOCOL};
use zcash_pir::{Lookup, Step};

const SERVER: &str = "https://pir.example";
const TXID: &str = "b57790cd00000000000000000000000000000000000000000000000000000001";
const ANCHOR: u32 = 3_733_338;
const ANCHOR_HASH: &str = "0000000000d230927fc8ccd6b654952cdcffc967265d5f2b2ad2c3a61510b7d8";
const MAINNET: &str = "00040fe8ec8471911baa1db1266ea15dd06b4a8a5c453883c000b031973dce08";

fn hash(text: &str) -> [u8; 32] {
    let mut hash: [u8; 32] = hex::decode(text).unwrap().try_into().unwrap();
    hash.reverse();
    hash
}

fn manifest() -> Manifest {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
    Manifest {
        protocol: PROTOCOL.into(),
        network: hash(MAINNET),
        salt: [2; 32],
        generation: 1,
        recovery_epoch: 0,
        coverage_start: ANCHOR - 4095,
        anchor_height: ANCHOR,
        anchor_hash: hash(ANCHOR_HASH),
        observed_ms: now.as_millis() as u64,
        entries: 0,
        rows_digest: [4; 32],
        public_digest: [5; 32],
    }
}

/// Starts a lookup and answers its first request.
fn start(manifest: &Manifest) -> (Lookup, Result<Step, Error>) {
    let mut lookup = Lookup::new(SERVER, TXID, ANCHOR - 40).unwrap();
    let Ok(Step::Request { url, body: None, .. }) = lookup.next(None) else { panic!("no request") };
    assert_eq!(url, format!("{SERVER}/status/v1/init"));
    let step = lookup.next(Some(serde_json::to_vec(manifest).unwrap()));
    (lookup, step)
}

#[test]
fn invalid_transaction_ids_are_refused() {
    for txid in ["", "00", &TXID[1..], &TXID.replace('b', "x")] {
        assert!(Lookup::new(SERVER, txid, 0).is_none(), "{txid}");
    }
}

#[test]
fn servers_without_https_are_refused() {
    let mut lookup = Lookup::new("http://pir.example", TXID, 0).unwrap();
    assert_eq!(lookup.next(None), Err(Error::Malformed));
}

#[test]
fn asks_for_the_block_before_it_trusts_the_server() {
    let (mut lookup, step) = start(&manifest());
    assert_eq!(step, Ok(Step::BlockHash { height: ANCHOR }));
    let step = lookup.next(Some(ANCHOR_HASH.into()));
    let Ok(Step::Request { url, body: None, .. }) = step else { panic!("{step:?}") };
    assert!(url.starts_with(&format!("{SERVER}/status/v1/session/")));
}

#[test]
fn another_chain_is_refused() {
    let (mut lookup, _) = start(&manifest());
    let other = ANCHOR_HASH.replace("d2", "d3");
    assert_eq!(lookup.next(Some(other.into())), Err(Error::Malformed));
    // Nothing goes on after an error.
    assert_eq!(lookup.next(Some(ANCHOR_HASH.into())), Err(Error::Cancelled));

    let mut testnet = manifest();
    testnet.network = [1; 32];
    let (mut lookup, _) = start(&testnet);
    assert_eq!(lookup.next(Some(ANCHOR_HASH.into())), Err(Error::Malformed));
}

#[test]
fn old_answers_are_refused() {
    let mut old = manifest();
    old.observed_ms -= 60_000;
    assert_eq!(start(&old).1, Err(Error::Stale));
}

#[test]
fn failed_steps_end_the_lookup() {
    let mut lookup = Lookup::new(SERVER, TXID, 0).unwrap();
    lookup.next(None).unwrap();
    assert_eq!(lookup.next(None), Err(Error::Unavailable));

    let mut lookup = Lookup::new(SERVER, TXID, 0).unwrap();
    lookup.next(None).unwrap();
    assert_eq!(lookup.next(Some(vec![b'1'; 70_000])), Err(Error::Malformed));

    let (mut lookup, _) = start(&manifest());
    assert_eq!(lookup.next(None), Err(Error::Unavailable));
    let (mut lookup, _) = start(&manifest());
    assert_eq!(lookup.next(Some(b"unknown".into())), Err(Error::Malformed));
}

fn curl(args: &[&str], body: &str) -> Vec<u8> {
    use std::io::Write;
    let mut child = Command::new("curl")
        .args(["-sSf", "-m", "30", "--retry", "2"])
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let body = hex::decode(body).unwrap();
    child.stdin.take().unwrap().write_all(&body).unwrap();
    child.wait_with_output().unwrap().stdout
}

/// Set `ZCASH_PIR_TXID` and `ZCASH_PIR_HEIGHT` to a transaction of the last day.
#[test]
#[ignore = "asks a public server"]
fn finds_a_real_transaction() {
    const PIR_SERVER: &str = "https://wallet-pir.valargroup.dev";
    let txid = std::env::var("ZCASH_PIR_TXID").unwrap();
    let mined: u32 = std::env::var("ZCASH_PIR_HEIGHT").unwrap().parse().unwrap();

    let try_look_up = |txid: &str| {
        let mut lookup = Lookup::new(PIR_SERVER, txid, mined - 40).unwrap();
        let mut answer = None;
        loop {
            answer = Some(match lookup.next(answer).ok()? {
                Step::Request { url, body: None, .. } => curl(&[&url], ""),
                Step::Request { url, body: Some(body), .. } => {
                    assert!(!body.contains(txid));
                    assert!(!body.contains(&hex::encode(hash(txid))));
                    let binary = "content-type: application/octet-stream";
                    curl(&["-H", binary, "--data-binary", "@-", &url], &body)
                }
                Step::BlockHash { height } => {
                    let url = format!("https://api.blockchair.com/zcash/raw/block/{height}");
                    let block = String::from_utf8(curl(&[&url], "")).unwrap();
                    let start = block.find("\"hash\":\"")? + 8;
                    block[start..start + 64].into()
                }
                step => return Some(step),
            });
        }
    };
    // The explorer can be some seconds behind the PIR server.
    let look_up = |txid: &str| {
        (0..10)
            .find_map(|_| {
                try_look_up(txid).or_else(|| {
                    std::thread::sleep(std::time::Duration::from_secs(8));
                    None
                })
            })
            .expect("an answer")
    };
    assert_eq!(look_up(&txid), Step::Mined { height: mined });
    assert!(matches!(look_up(TXID), Step::NotFound { .. }));
}
