// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! The few contract calls and events, encoded by hand.

use std::{fmt, str::FromStr};

use ark_bn254::Fr;
use ark_ff::PrimeField;
use ruint::aliases::U256;
use serde::{Deserialize, Serialize, Serializer};

use crate::{hash::keccak, Error};

/// The address of an account or a contract.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(try_from = "String")]
pub struct Address(pub [u8; 20]);

impl fmt::Display for Address {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&to_hex(&self.0))
    }
}

impl FromStr for Address {
    type Err = Error;

    fn from_str(text: &str) -> Result<Self, Error> {
        let bytes = from_hex(text).ok_or(Error::InvalidAddress)?;
        bytes.try_into().map(Self).map_err(|_| Error::InvalidAddress)
    }
}

impl TryFrom<String> for Address {
    type Error = Error;

    fn try_from(text: String) -> Result<Self, Error> {
        text.parse()
    }
}

impl TryFrom<U256> for Address {
    type Error = Error;

    fn try_from(word: U256) -> Result<Self, Error> {
        match word.to_be_bytes::<32>().split_first_chunk::<12>() {
            Some(([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], address)) => {
                Ok(Self(address.try_into().expect("20 bytes")))
            }
            _ => Err(Error::InvalidAddress),
        }
    }
}

impl Serialize for Address {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

/// The struct `Withdrawal` of the contracts.
pub(crate) struct Withdrawal {
    /// The contract that may use the proof.
    pub processor: Address,
    /// What this contract needs, in whole words.
    pub data: Vec<u8>,
}

/// A call or a value being encoded, in words of 32 bytes.
#[derive(Default)]
pub struct Words(Vec<u8>);

impl Words {
    pub fn call(signature: &str) -> Self {
        Self(keccak(&[signature.as_bytes()])[..4].to_vec())
    }

    pub fn uint(mut self, value: impl Into<U256>) -> Self {
        self.0.extend(value.into().to_be_bytes::<32>());
        self
    }

    pub fn hash(mut self, hash: [u8; 32]) -> Self {
        self.0.extend(hash);
        self
    }

    pub fn address(self, address: Address) -> Self {
        self.uint(U256::from_be_slice(&address.0))
    }

    pub(crate) fn withdrawal(self, withdrawal: &Withdrawal) -> Self {
        let mut words = self
            .address(withdrawal.processor)
            .uint(U256::from(64))
            .uint(U256::from(withdrawal.data.len()));
        words.0.extend(&withdrawal.data);
        words
    }

    pub fn bytes(self) -> Vec<u8> {
        self.0
    }

    pub fn hex(self) -> String {
        to_hex(&self.0)
    }
}

/// The first topic of an event.
pub fn topic(signature: &str) -> String {
    to_hex(&keccak(&[signature.as_bytes()]))
}

pub(crate) fn to_hex(bytes: &[u8]) -> String {
    format!("0x{}", hex::encode(bytes))
}

pub(crate) fn from_hex(text: &str) -> Option<Vec<u8>> {
    hex::decode(text.strip_prefix("0x")?).ok()
}

/// Returns `None` if `text` isn't hexadecimal or doesn't have whole words.
pub(crate) fn parse_words(text: &str) -> Option<Vec<U256>> {
    let bytes = from_hex(text)?;
    let (words, []) = bytes.as_chunks::<32>() else { return None };
    Some(words.iter().map(|word| U256::from_be_bytes(*word)).collect())
}

pub(crate) fn to_field(word: U256) -> Fr {
    Fr::from_be_bytes_mod_order(&word.to_be_bytes::<32>())
}
