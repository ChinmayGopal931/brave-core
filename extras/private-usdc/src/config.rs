// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use std::num::NonZeroU32;

use ark_bn254::Fr;
use ruint::aliases::U256;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

use crate::{abi::Address, hash::keccak_field, Error};

const SEPOLIA_CHAIN_ID: u64 = 11_155_111;

/// Where the pool and its servers are. The default is the USDC pool on
/// Ethereum.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Config {
    pub chain_id: u64,
    pub entrypoint: Address,
    pub pool: Address,
    /// The pools for other tokens. Wallets number the deposits in all pools of
    /// the entrypoint together.
    pub other_pools: Vec<Address>,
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

fn address(text: &str) -> Address {
    text.parse().expect("a valid address")
}

impl Default for Config {
    fn default() -> Self {
        Self {
            chain_id: 1,
            entrypoint: address("0x6818809EefCe719E480a7526D76bD3e561526b46"),
            pool: address("0xb419c2867aB3CBc78921660cB95150d95A94ce86"),
            // All others on December 31, 2026.
            other_pools: vec![
                address("0xf241d57c6debae225c0f2e6ea1529373c9a9c9fb"),
                address("0x05e4dbd71b56861eed2aaa12d00a797f04b5d3c0"),
                address("0xbbda2173cdfea1c3bd7f2908798f1265301d750c"),
                address("0x1c31c03b8cb2ee674d0f11de77135536db828257"),
                address("0xe859c0bd25f260baee534fb52e307d3b64d24572"),
                address("0x1a604e9dfa0efdc7ffda378af16cb81243b61633"),
                address("0xf973f4b180a568157cd7a0e6006449139e6bfc32"),
                address("0xe6d36b33b00a7c0cb0c2a8d39d07e7db0c526abc"),
                address("0xc0a8bc0f4f982b4d4f1ffae8f4fccb58c9b29c98"),
                address("0xc6c769fac7aabeadd31a03fae5ca0ec5b4c50f84"),
                address("0x7d2959bcfb936a84531518e8391ddba844e03ebe"),
                address("0xd14f4b36e1d1d98c218db782c49149876042bc56"),
                address("0xb4b5fd38fd4788071d7287e3cb52948e0d10b23e"),
            ],
            token: address("0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"),
            lists: "https://api.0xbow.io".into(),
            relayer: "https://fastrelay.xyz/relayer".into(),
            start_block: 22_153_713,
            log_range: NonZeroU32::new(2000).expect("not zero"),
        }
    }
}

impl Config {
    /// The pool for the test USDC of Circle.
    pub fn sepolia() -> Self {
        Self {
            chain_id: SEPOLIA_CHAIN_ID,
            entrypoint: address("0x34A2068192b1297f2a7f85D7D8CdE66F8F0921cB"),
            pool: address("0x0b062Fe33c4f1592D8EA63f9a0177FcA44374C0f"),
            other_pools: vec![
                address("0x644d5A2554d36e27509254F32ccfeBe8cd58861f"),
                address("0x6709277E170DEe3E54101cDb73a450E392ADfF54"),
            ],
            token: address("0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238"),
            lists: "https://dw.0xbow.io".into(),
            start_block: 8_461_455,
            ..Self::default()
        }
    }

    pub(crate) fn for_chain(chain_id: u64) -> Self {
        match chain_id {
            SEPOLIA_CHAIN_ID => Self::sepolia(),
            _ => Self::default(),
        }
    }

    /// Every value that `json` doesn't have stays the default for its chain.
    pub fn from_json(json: &str) -> Result<Self, Error> {
        let values: Map<String, Value> = serde_json::from_str(json)?;
        let default = values
            .get("chainId")
            .and_then(Value::as_u64)
            .map_or_else(Self::default, Self::for_chain);
        let mut config = json!(default);
        config.as_object_mut().expect("an object").extend(values);
        Ok(serde_json::from_value(config)?)
    }

    /// The chain ID as the wallet and the relayer write it, for example "0x1".
    pub(crate) fn hex_chain_id(&self) -> String {
        format!("{:#x}", self.chain_id)
    }

    /// The number that ties a proof to this pool on this chain.
    pub fn scope(&self) -> Fr {
        let chain_id = U256::from(self.chain_id).to_be_bytes::<32>();
        keccak_field(&[&self.pool.0[..], &chain_id, &self.token.0].concat())
    }
}
