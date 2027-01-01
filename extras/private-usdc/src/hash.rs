// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! Keccak is the hash function of the contracts and Poseidon that of the
//! proofs.

use ark_bn254::Fr;
use ark_ff::PrimeField;
use sha3::{Digest, Keccak256};

pub fn keccak(parts: &[&[u8]]) -> [u8; 32] {
    let mut hash = Keccak256::new();
    parts.iter().for_each(|part| hash.update(part));
    hash.finalize().into()
}

/// A hash as the contracts bring it into the field of the proofs.
pub fn keccak_field(data: &[u8]) -> Fr {
    Fr::from_be_bytes_mod_order(&keccak(&[data]))
}

/// Takes 1 to 3 inputs.
pub fn poseidon(inputs: &[Fr]) -> Fr {
    poseidon_rust::poseidon_hash(inputs).expect("1 to 3 inputs")
}
