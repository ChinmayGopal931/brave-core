// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use std::num::NonZeroU32;

use ark_bn254::Fr;
use ruint::aliases::U256;
use serde::Deserialize;

use crate::{abi::Address, hash::keccak_field, Error};

/// Where the pool and its servers are. The default is the USDC pool on
/// Ethereum.
#[derive(Clone, Debug, Deserialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub struct Config {
    pub chain_id: u64,
    pub entrypoint: Address,
    pub pool: Address,
    pub token: Address,
    /// The server that lists all deposits and all approved ones.
    pub lists: String,
    /// The server that sends payments, so that the receiver needs no ETH.
    pub relayer: String,
    /// The first block that can have a deposit of this wallet.
    pub start_block: u64,
    /// The most blocks that the node accepts in one `eth_getLogs`.
    pub log_range: NonZeroU32,
}

impl Default for Config {
    fn default() -> Self {
        let address = |text: &str| text.parse().expect("a valid address");
        Self {
            chain_id: 1,
            entrypoint: address("0x6818809EefCe719E480a7526D76bD3e561526b46"),
            pool: address("0xb419c2867aB3CBc78921660cB95150d95A94ce86"),
            token: address("0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"),
            lists: "https://api.0xbow.io".into(),
            relayer: "https://fastrelay.xyz/relayer".into(),
            start_block: 22_153_713,
            log_range: NonZeroU32::new(2000).expect("not zero"),
        }
    }
}

impl Config {
    /// Every value that `json` doesn't have stays the default.
    pub fn from_json(json: &str) -> Result<Self, Error> {
        Ok(serde_json::from_str(json)?)
    }

    /// The number that ties a proof to this pool on this chain.
    pub fn scope(&self) -> Fr {
        let chain_id = U256::from(self.chain_id).to_be_bytes::<32>();
        keccak_field(&[&self.pool.0[..], &chain_id, &self.token.0].concat())
    }
}
