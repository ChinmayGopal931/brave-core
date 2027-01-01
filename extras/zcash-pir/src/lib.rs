// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! Finds out if a Zcash transaction is mined. The server can't tell which
//! transaction the question is about (private information retrieval, PIR).

mod exchange;
mod ffi;

use std::{
    fmt,
    future::Future,
    pin::Pin,
    task::{Context, Poll, Waker},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::Serialize;
use zakura_pir_client::status::{
    transport::PendingClient, AnchorVerifier, Error, Hash, LocalCoverageContext, Observation,
};

use exchange::{Answer, Exchange};

/// The hash of Zcash's first block. It names the main network.
const MAINNET: &str = "00040fe8ec8471911baa1db1266ea15dd06b4a8a5c453883c000b031973dce08";

/// What the caller has to do next.
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", rename_all_fields = "camelCase", tag = "type")]
pub enum Step {
    /// Send this request and return the body of the answer.
    Request {
        url: String,
        /// In hexadecimal digits. A request without a body is a GET.
        #[serde(skip_serializing_if = "Option::is_none")]
        body: Option<String>,
        /// A longer answer is wrong.
        max_bytes: usize,
    },
    /// Ask another server for the hash of this block and return its text.
    BlockHash {
        height: u32,
    },
    Mined {
        height: u32,
    },
    /// No block up to `height` has the transaction.
    NotFound {
        height: u32,
    },
}

/// Text as a user would see it, with the first byte last.
fn parse_hash(text: &str) -> Option<Hash> {
    let mut hash = Hash::default();
    hex::decode_to_slice(text, &mut hash).ok()?;
    hash.reverse();
    Some(hash)
}

type Work = Pin<Box<dyn Future<Output = Result<Step, Error>>>>;

/// One question about one transaction.
pub struct Lookup {
    exchange: Exchange,
    // Empties when the lookup ends.
    work: Option<Work>,
}

impl fmt::Debug for Lookup {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Lookup").finish_non_exhaustive()
    }
}

impl Lookup {
    /// `txid` is the text that block explorers show. No block below
    /// `earliest_height` can have the transaction.
    pub fn new(server: &str, txid: &str, earliest_height: u32) -> Option<Self> {
        let exchange = Exchange::default();
        let work = look_up(exchange.clone(), server.to_owned(), parse_hash(txid)?, earliest_height);
        Some(Self { exchange, work: Some(Box::pin(work)) })
    }

    /// `answer` is for the last step, `None` if that failed or for the first
    /// call.
    pub fn next(&mut self, answer: Answer) -> Result<Step, Error> {
        let work = self.work.as_mut().ok_or(Error::Cancelled)?;
        self.exchange.set_answer(answer);
        let result = match work.as_mut().poll(&mut Context::from_waker(Waker::noop())) {
            // The work only ever waits for the caller.
            Poll::Pending => return self.exchange.take_step().ok_or(Error::Pir),
            Poll::Ready(result) => result,
        };
        self.work = None;
        result
    }
}

async fn look_up(
    exchange: Exchange,
    server: String,
    txid: Hash,
    earliest_height: u32,
) -> Result<Step, Error> {
    let pending = PendingClient::fetch(&exchange, &server, now_ms).await?;
    let height = pending.manifest().anchor_height;
    let hash = exchange.block_hash(height).await?;
    let anchor = KnownBlock { height, hash };
    let client = pending.accept(&exchange, &anchor).await?;
    let coverage = LocalCoverageContext {
        earliest_possible_inclusion: Some(earliest_height),
        required_through: None,
    };
    match client.observe(&exchange, &txid, coverage).await? {
        Observation::Mined(height) => Ok(Step::Mined { height }),
        // After `Forked` the transaction can still get into another block.
        Observation::NotFound | Observation::Mempool | Observation::Forked => {
            Ok(Step::NotFound { height })
        }
    }
}

/// A block that another server has confirmed. Without it, the PIR server could
/// answer for a chain of its own.
struct KnownBlock {
    height: u32,
    hash: Hash,
}

impl AnchorVerifier for KnownBlock {
    fn network(&self) -> Hash {
        parse_hash(MAINNET).expect("a valid hash")
    }

    fn accepts(&self, height: u32, hash: &Hash) -> bool {
        (height, hash) == (self.height, &self.hash)
    }
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |time| time.as_millis() as u64)
}
