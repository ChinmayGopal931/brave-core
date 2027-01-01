// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! Reads the memos of a raw transaction.
//!
//! Only the Orchard and Ironwood actions are read, the rest is skipped. The
//! consensus branch is not checked, because a network upgrade can keep the
//! transaction formats. Formats: v5 https://zips.z.cash/zip-0225,
//! v6 https://zips.z.cash/zip-0229, v7 https://zips.z.cash/zip-0248

use std::io::{self, Read};

use orchard::{
    keys::{FullViewingKey, PreparedIncomingViewingKey, Scope},
    note_encryption::{DomainVersion, IronwoodVersion, NoteEncryptionDomain, OrchardVersion},
    Action,
};
use zcash_encoding::{CompactSize, Vector};
use zcash_note_encryption::batch;
use zcash_primitives::transaction::components::orchard::read_action_without_auth;
use zcash_protocol::{
    constants::{V5_TX_VERSION, V5_VERSION_GROUP_ID, V6_TX_VERSION, V6_VERSION_GROUP_ID},
    memo::Memo,
};

use crate::{ffi::CxxOrchardNoteMemo, Error};

const OVERWINTERED_FLAG: u32 = 1 << 31;
const V7_TX_VERSION: u32 = 7;
const V7_VERSION_GROUP_ID: u32 = 0x8787_a320;

const CONSENSUS_BRANCH_ID_SIZE: usize = 4;
const LOCK_TIME_SIZE: usize = 4;
const EXPIRY_HEIGHT_SIZE: usize = 4;
const VALUE_SIZE: usize = 8;
const ANCHOR_SIZE: usize = 32;
const SIGNATURE_SIZE: usize = 64;

const OUTPOINT_SIZE: usize = 32 + 4;
const SEQUENCE_SIZE: usize = 4;

// cv, nullifier, rk
const SAPLING_SPEND_SIZE: usize = 32 + 32 + 32;
// cv, cmu, ephemeral key, note ciphertext, outgoing ciphertext
const SAPLING_OUTPUT_SIZE: usize = 32 + 32 + 32 + 580 + 80;
const SAPLING_PROOF_SIZE: usize = 192;

const ORCHARD_FLAGS_SIZE: usize = 1;

// Bundle type and variant.
const V7_ORCHARD_BUNDLE_ID: (u64, u64) = (3, 0);
const V7_IRONWOOD_BUNDLE_ID: (u64, u64) = (4, 0);

type UnsignedAction = Action<()>;

#[derive(Default)]
struct TransactionActions {
    orchard: Vec<UnsignedAction>,
    ironwood: Vec<UnsignedAction>,
}

fn read_u32(data: &mut &[u8]) -> io::Result<u32> {
    let mut bytes = [0; 4];
    data.read_exact(&mut bytes)?;
    Ok(u32::from_le_bytes(bytes))
}

fn read_count(data: &mut &[u8]) -> io::Result<usize> {
    CompactSize::read_t(data)
}

fn skip(data: &mut &[u8], count: usize, item_size: usize) -> io::Result<()> {
    *data = count
        .checked_mul(item_size)
        .and_then(|size| data.get(size..))
        .ok_or(io::ErrorKind::UnexpectedEof)?;
    Ok(())
}

/// Reads bytes that come after their number.
fn read_bytes<'a>(data: &mut &'a [u8]) -> io::Result<&'a [u8]> {
    let size = read_count(data)?;
    data.split_off(..size).ok_or(io::ErrorKind::UnexpectedEof.into())
}

fn expect_end(data: &[u8]) -> io::Result<()> {
    if data.is_empty() {
        Ok(())
    } else {
        Err(io::ErrorKind::InvalidData.into())
    }
}

fn skip_transparent_bundle(data: &mut &[u8]) -> io::Result<()> {
    for _ in 0..read_count(data)? {
        skip(data, 1, OUTPOINT_SIZE)?;
        read_bytes(data)?; // Script
        skip(data, 1, SEQUENCE_SIZE)?;
    }
    for _ in 0..read_count(data)? {
        skip(data, 1, VALUE_SIZE)?;
        read_bytes(data)?; // Script
    }
    Ok(())
}

fn skip_sapling_bundle(data: &mut &[u8]) -> io::Result<()> {
    let spends = read_count(data)?;
    skip(data, spends, SAPLING_SPEND_SIZE)?;
    let outputs = read_count(data)?;
    skip(data, outputs, SAPLING_OUTPUT_SIZE)?;
    if spends == 0 && outputs == 0 {
        return Ok(());
    }
    skip(data, 1, VALUE_SIZE)?;
    if spends > 0 {
        skip(data, 1, ANCHOR_SIZE)?;
    }
    skip(data, spends, SAPLING_PROOF_SIZE + SIGNATURE_SIZE)?;
    skip(data, outputs, SAPLING_PROOF_SIZE)?;
    skip(data, 1, SIGNATURE_SIZE)
}

/// Skips the parts of a v5 or v6 transaction before its Orchard bundle.
fn skip_to_orchard_bundle(data: &mut &[u8]) -> io::Result<()> {
    skip(data, 1, LOCK_TIME_SIZE + EXPIRY_HEIGHT_SIZE)?;
    skip_transparent_bundle(data)?;
    skip_sapling_bundle(data)
}

fn read_actions(data: &mut &[u8]) -> io::Result<Vec<UnsignedAction>> {
    Vector::read(data, |data| read_action_without_auth(data))
}

/// Reads an Orchard or Ironwood bundle of a v5 or v6 transaction.
fn read_bundle(data: &mut &[u8]) -> io::Result<Vec<UnsignedAction>> {
    let actions = read_actions(data)?;
    if !actions.is_empty() {
        skip(data, 1, ORCHARD_FLAGS_SIZE + VALUE_SIZE + ANCHOR_SIZE)?;
        // The proofs.
        read_bytes(data)?;
        // One signature for each action and one for the bundle.
        skip(data, actions.len() + 1, SIGNATURE_SIZE)?;
    }
    Ok(actions)
}

fn read_v7_bundle_id(data: &mut &[u8]) -> io::Result<(u64, u64)> {
    Ok((CompactSize::read(&mut *data)?, CompactSize::read(data)?))
}

/// Reads the effecting data of an Orchard or Ironwood bundle.
fn read_v7_bundle(mut data: &[u8]) -> io::Result<Vec<UnsignedAction>> {
    let actions = read_actions(&mut data)?;
    skip(&mut data, 1, ORCHARD_FLAGS_SIZE)?;
    expect_end(data)?;
    Ok(actions)
}

fn read_v7_bundles(data: &mut &[u8]) -> io::Result<TransactionActions> {
    skip(data, 1, EXPIRY_HEIGHT_SIZE)?;
    // Value pool deltas.
    for _ in 0..read_count(data)? {
        read_v7_bundle_id(data)?;
        skip(data, 1, VALUE_SIZE)?;
    }

    let mut actions = TransactionActions::default();
    for _ in 0..read_count(data)? {
        let id = read_v7_bundle_id(data)?;
        let effecting_data = read_bytes(data)?;
        match id {
            V7_ORCHARD_BUNDLE_ID => actions.orchard = read_v7_bundle(effecting_data)?,
            V7_IRONWOOD_BUNDLE_ID => actions.ironwood = read_v7_bundle(effecting_data)?,
            _ => {}
        }
    }

    // Authorizing data.
    for _ in 0..read_count(data)? {
        read_v7_bundle_id(data)?;
        read_bytes(data)?;
    }
    Ok(actions)
}

fn read_transaction(mut transaction: &[u8]) -> io::Result<TransactionActions> {
    let data = &mut transaction;
    let version = read_u32(data)? ^ OVERWINTERED_FLAG;
    let version_group_id = read_u32(data)?;
    skip(data, 1, CONSENSUS_BRANCH_ID_SIZE)?;

    let actions = match (version, version_group_id) {
        (V5_TX_VERSION, V5_VERSION_GROUP_ID) => {
            skip_to_orchard_bundle(data)?;
            TransactionActions { orchard: read_bundle(data)?, ironwood: vec![] }
        }
        (V6_TX_VERSION, V6_VERSION_GROUP_ID) => {
            skip_to_orchard_bundle(data)?;
            TransactionActions { orchard: read_bundle(data)?, ironwood: read_bundle(data)? }
        }
        (V7_TX_VERSION, V7_VERSION_GROUP_ID) => read_v7_bundles(data)?,
        _ => return Err(io::ErrorKind::Unsupported.into()),
    };
    expect_end(data)?;
    Ok(actions)
}

fn memo_text(memo: &[u8]) -> String {
    match Memo::from_bytes(memo) {
        Ok(Memo::Text(text)) => text.into(),
        _ => String::new(),
    }
}

fn decrypt_memos<V: DomainVersion>(
    actions: Vec<UnsignedAction>,
    ivks: &[PreparedIncomingViewingKey],
    fvk: &FullViewingKey,
) -> Vec<CxxOrchardNoteMemo> {
    let outputs: Vec<_> = actions
        .into_iter()
        .map(|action| (NoteEncryptionDomain::<V>::for_action(&action), action))
        .collect();
    batch::try_note_decryption(ivks, &outputs)
        .into_iter()
        .flatten()
        .map(|((note, _, memo), _)| CxxOrchardNoteMemo {
            nullifier: note.nullifier(fvk).to_bytes(),
            text: memo_text(&memo),
        })
        .collect()
}

/// Decrypts the memos of the notes in the transaction that belong to the key.
pub(crate) fn read_note_memos(
    transaction: &[u8],
    fvk_bytes: &[u8; 96],
) -> Result<Vec<CxxOrchardNoteMemo>, Error> {
    let actions = read_transaction(transaction).map_err(|_| Error::TransactionFormatError)?;
    let fvk = FullViewingKey::from_bytes(fvk_bytes).ok_or(Error::FvkError)?;
    let ivks = [Scope::External, Scope::Internal]
        .map(|scope| PreparedIncomingViewingKey::new(&fvk.to_ivk(scope)));
    let mut memos = decrypt_memos::<OrchardVersion>(actions.orchard, &ivks, &fvk);
    memos.extend(decrypt_memos::<IronwoodVersion>(actions.ironwood, &ivks, &fvk));
    Ok(memos)
}
