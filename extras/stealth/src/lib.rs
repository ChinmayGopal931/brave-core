// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

mod ffi;

use std::collections::HashSet;

use alloy::{
    primitives::{hex, Address, Bytes, B256, U256},
    rpc::types::TransactionRequest,
    sol,
    sol_types::SolEvent,
};
use kohaku_stealth::{
    contracts::{announce, Deployment},
    scheme3::{Account, ExportableSpendKey, SchemeId3, StealthScheme},
};
use serde::Deserialize;

const META_BYTES: usize = 1250;
const PREFIX: &str = "st:eth:0x";
const MAX_LOGS: usize = 1024;
const MAX_MATCHES: usize = 32;

// The SDK's RPC decoder is private. Brave supplies logs through its own RPC
// service so the library never needs a provider or a network connection.
sol! {
    event Announcement(
        uint256 indexed schemeId, address indexed stealthAddress,
        address indexed caller, bytes ephemeralPubKey, bytes metadata
    );
}

/// Fresh destination and unsigned mainnet announcement, in that order.
/// The caller must confirm the announcement before paying this destination.
pub fn prepare_payment(code: &str) -> Option<(Address, TransactionRequest)> {
    if code.len() != PREFIX.len() + 2 * META_BYTES {
        return None;
    }
    let bytes = hex::decode_to_array::<_, META_BYTES>(code.strip_prefix(PREFIX)?).ok()?;
    let recipient = SchemeId3::meta_from_bytes(&bytes)?;
    let payment = SchemeId3::announce_random(&recipient).ok()?;
    Some((Address::from(payment.stealth_address), announce(&Deployment::ETHEREUM, &payment)))
}

fn meta_address(secret: &[u8; 32]) -> Option<[u8; META_BYTES]> {
    let account = Account::from_secret(secret).ok()?;
    SchemeId3::meta_to_bytes(account.meta_address()).try_into().ok()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Log {
    address: Address,
    topics: [B256; 4],
    data: Bytes,
    block_number: U256,
    removed: bool,
}

impl Log {
    fn payment(&self, from: u32, to: u32) -> Option<kohaku_stealth::scheme3::Announcement> {
        if self.removed
            || self.address != Deployment::ETHEREUM.announcer
            || self.block_number < U256::from(from)
            || self.block_number > U256::from(to)
            || self.data.len() > 8192
        {
            return None;
        }
        let event = Announcement::decode_raw_log_validate(self.topics, &self.data).ok()?;
        if event.schemeId != U256::from(SchemeId3::SCHEME_ID) {
            return None;
        }
        SchemeId3::announcement_from_bytes(
            &event.stealthAddress.into_array(),
            &event.ephemeralPubKey,
            &event.metadata,
        )
    }
}

fn scan(
    secret: &[u8; 32],
    from: u32,
    to: u32,
    json: &[u8],
    mut found: impl FnMut(&[u8; 20], &[u8; 32]),
) -> Option<()> {
    if from > to || u64::from(from) < Deployment::ETHEREUM.deployed_block {
        return None;
    }
    let logs: Vec<Log> = serde_json::from_slice(json).ok()?;
    if logs.len() > MAX_LOGS {
        return None;
    }
    let account = Account::from_secret(secret).ok()?;
    let scanner = account.scanner().ok()?;
    let mut seen = HashSet::new();
    for log in logs {
        let Some(payment) = log.payment(from, to) else { continue };
        let Some(matched) = SchemeId3::scan(&scanner, &payment) else { continue };
        let address = SchemeId3::match_address(&matched);
        if !seen.insert(address) {
            continue;
        }
        if seen.len() > MAX_MATCHES {
            return None;
        }
        let key = account.spend_key(&matched).ok()?;
        let bytes: &[u8; 32] = SchemeId3::spend_key_bytes(&key).try_into().ok()?;
        let signer = k256::ecdsa::SigningKey::from_slice(bytes).ok()?;
        if Address::from_private_key(&signer).into_array() != address {
            return None;
        }
        found(&address, bytes);
    }
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use alloy::sol_types::SolCall;
    use serde_json::{json, Value};

    sol! {
        function announce(uint256 schemeId, address stealthAddress, bytes ephemeralPubKey, bytes metadata);
    }

    const BLOCK: u32 = 23_000_000;
    const SEED: [u8; 32] = [0x71; 32];

    fn code(seed: &[u8; 32]) -> String {
        format!("{PREFIX}{}", hex::encode(meta_address(seed).unwrap()))
    }

    // Turn the sender's actual ABI calldata into the corresponding mined log.
    fn send(id: &str) -> (Address, Value) {
        let (address, tx) = prepare_payment(id).unwrap();
        assert_eq!(tx.chain_id, Some(1));
        assert_eq!(tx.to, Some(Deployment::ETHEREUM.announcer.into()));
        let input = tx.input.input().unwrap();
        let call = announceCall::abi_decode_validate(input).unwrap();
        assert_eq!(call.stealthAddress, address);
        assert_eq!(call.schemeId, U256::from(3));
        let event = Announcement {
            schemeId: call.schemeId,
            stealthAddress: address,
            caller: Address::repeat_byte(0x12),
            ephemeralPubKey: call.ephemeralPubKey,
            metadata: call.metadata,
        }
        .encode_log_data();
        (
            address,
            json!({
                "address": Deployment::ETHEREUM.announcer,
                "blockNumber": U256::from(BLOCK),
                "removed": false, "topics": event.topics(), "data": event.data,
            }),
        )
    }

    fn receive(seed: &[u8; 32], logs: &[Value]) -> Vec<Address> {
        let mut accounts = vec![];
        scan(seed, BLOCK, BLOCK, &serde_json::to_vec(logs).unwrap(), |address, key| {
            let signer = k256::ecdsa::SigningKey::from_slice(key).unwrap();
            assert_eq!(Address::from_private_key(&signer), Address::from(*address));
            accounts.push(Address::from(*address));
        })
        .unwrap();
        accounts
    }

    #[test]
    fn native_wallet_fixture_matches_the_pinned_deployment_and_scheme() {
        let fixture: Log =
            serde_json::from_str(include_str!("../tests/announcement.json")).unwrap();
        let payment = fixture.payment(BLOCK, BLOCK).unwrap();
        assert_eq!(
            Address::from(payment.stealth_address).to_checksum(None),
            "0xdA68152aAdd0546949E9d0B5F35b18dc1f4f8b27"
        );
    }

    #[test]
    fn sender_rotates_and_restored_recipient_can_spend_both() {
        let id = code(&SEED);
        let (a, first) = send(&id);
        let (b, second) = send(&id);
        assert_ne!(a, b);
        let logs = [first.clone(), send(&code(&[5; 32])).1, second, first];
        assert_eq!(receive(&SEED, &logs), [a, b]);
        assert_eq!(receive(&SEED, &logs), [a, b]);
        assert!(receive(&[9; 32], &logs).is_empty());
    }

    #[test]
    fn ignores_removed_forged_and_unrelated_events() {
        let (address, good) = send(&code(&SEED));
        let mut logs = vec![good.clone(); 7];
        logs[0]["removed"] = json!(true);
        logs[1]["blockNumber"] = json!("0x1");
        logs[2]["address"] = json!(Address::ZERO);
        logs[3]["topics"][1] = json!(B256::ZERO);
        logs[4]["topics"][2] = json!(B256::ZERO);
        logs[5]["topics"][0] = json!(B256::ZERO);
        logs[6]["data"] = json!("0x0102");
        assert!(receive(&SEED, &logs).is_empty());
        logs.push(good);
        assert_eq!(receive(&SEED, &logs), [address]);
    }

    #[test]
    fn never_treats_a_public_account_or_another_scheme_as_a_stealth_id() {
        assert!(prepare_payment(&Address::ZERO.to_string()).is_none());
        assert!(prepare_payment(&format!("{PREFIX}{}", "01".repeat(66))).is_none());
        assert!(prepare_payment(&code(&SEED).replace("eth:", "sep:")).is_none());
        assert!(prepare_payment(&format!("{PREFIX}{}", "00".repeat(META_BYTES))).is_none());
        assert!(scan(&SEED, BLOCK, BLOCK, b"not json", |_, _| panic!()).is_none());
    }
}
