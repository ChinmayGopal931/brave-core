// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! A private USDC balance in the Privacy Pools of 0xbow, for a wallet that
//! makes its own network requests.
//!
//! Nothing here opens a connection, reads a file or starts a thread. The
//! functions of [`Wallet`] return the requests that are needed and the caller
//! sends them the way it wants to, for example through Tor. No request contains
//! a key or an address of the wallet. The quote and the payment contain the
//! receiver and the amount.
//!
//! The notes are found and spent as in the Kohaku plugin
//! `@kohaku-eth/privacy-pools`.

pub mod abi;
mod amount;
mod config;
mod error;
mod ffi;
pub mod hash;
pub mod keys;
mod note;
mod pool;
mod prove;
mod request;
pub mod tree;
mod wallet;

pub use amount::{Amount, Bps};
pub use config::Config;
pub use error::Error;
pub use prove::{Circuit, Prover};
pub use request::Request;
pub use wallet::{Balance, BalanceNote, Deposit, Payment, Transaction, Wallet};
