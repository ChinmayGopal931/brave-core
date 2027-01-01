// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use serde_json::json;

use super::Wallet;
use crate::{
    abi::Words,
    note::find_notes,
    pool::{ChainState, Lists, Pool},
    request::{node_result, Answer, Quantity, Request},
    Config, Error,
};

/// Blocks that are read again in every sync, in case the chain dropped some.
const REORG_BLOCKS: u64 = 64;

/// The most log requests in one sync. The whole history of the pool needs 2,300
/// at the end of 2026.
const MAX_LOG_REQUESTS: u64 = 20_000;

/// What a sync waits for.
pub(super) enum Round {
    /// The lists of the server and the number of the last block.
    Head { first_leaf: Option<usize> },
    /// The contracts in block `head` and the events since block `from`.
    Chain { lists: Lists, from: u64, head: u64, request_count: usize, first_leaf: usize },
}

impl Wallet {
    /// Starts a sync and returns its first requests. Give the answers to
    /// [`Self::continue_sync`], and so on until there are no more requests.
    pub fn start_sync(&mut self) -> Vec<Request> {
        let config = &self.config;
        let Config { lists, chain_id, .. } = config;
        let mut requests = vec![
            Request::get(
                format!("{lists}/{chain_id}/public/mt-leaves"),
                ("X-Pool-Scope", config.scope().to_string()),
            ),
            Request::node(config, "eth_blockNumber", json!([])),
        ];
        let default = Config::for_chain(*chain_id);
        let first_leaf = if let Some(pool) = &self.pool {
            Some(pool.first_leaf)
        } else if config.start_block == 0
            || (config.pool == default.pool && config.start_block <= default.start_block)
        {
            Some(0)
        } else {
            // A wallet can start scanning after other people already deposited.
            let before = format!("{:#x}", config.start_block - 1);
            let data = Words::call("currentTreeSize()").hex();
            requests.push(Request::node(
                config,
                "eth_call",
                json!([{ "to": config.pool, "data": data }, before]),
            ));
            None
        };
        self.round = Some(Round::Head { first_leaf });
        requests
    }

    /// `answers` is a JSON array with the bodies in the order of the requests
    /// and null for a request that failed. Only the lists may be missing. A
    /// sync that fails doesn't change the balance.
    pub fn continue_sync(&mut self, answers: &str) -> Result<Vec<Request>, Error> {
        let answers: Vec<Answer> = serde_json::from_str(answers)?;
        match self.round.take().ok_or(Error::NoSyncRunning)? {
            Round::Head { first_leaf } => {
                let [lists, head, prefix @ ..] = &answers[..] else {
                    return Err(Error::MissingAnswer);
                };
                let first_leaf = match (first_leaf, prefix) {
                    (Some(size), []) => size,
                    (None, [answer]) => {
                        let size: String = node_result(*answer)?;
                        // An undeployed pool has no return data.
                        if size == "0x" {
                            0
                        } else {
                            usize::try_from(Quantity::try_from(size)?.0)
                                .map_err(|_| Error::InvalidNodeAnswer("tree size"))?
                        }
                    }
                    _ => return Err(Error::MissingAnswer),
                };
                let Quantity(head) = node_result(*head)?;
                let from = self
                    .pool
                    .as_ref()
                    .map_or(0, |pool| pool.head.saturating_sub(REORG_BLOCKS))
                    .max(self.config.start_block);
                let log_range = u64::from(self.config.log_range.get());
                if head < from || (head - from) / log_range > MAX_LOG_REQUESTS {
                    return Err(Error::InvalidHead(head));
                }
                let requests = self.chain_requests(from, head);
                self.round = Some(Round::Chain {
                    lists: Lists::parse(*lists),
                    first_leaf,
                    from,
                    head,
                    request_count: requests.len(),
                });
                Ok(requests)
            }
            Round::Chain { lists, from, head, request_count, first_leaf } => {
                if answers.len() != request_count {
                    return Err(Error::MissingAnswer);
                }
                let chain = ChainState::parse(&answers, self.config.pool)?;
                chain.check_history(self.pool.as_ref(), from, first_leaf)?;
                let pool = Pool::new(self.pool.take(), lists, chain, from, head, first_leaf);
                (self.notes, self.next_deposit) = find_notes(&self.keys, &pool.events);
                self.pool = Some(pool);
                Ok(vec![])
            }
        }
    }

    /// [`ChainState::parse`] reads the answers in this order.
    fn chain_requests(&self, from: u64, head: u64) -> Vec<Request> {
        let Config { entrypoint, pool, token, log_range, .. } = self.config;
        let pools: Vec<_> = self.config.other_pools.iter().copied().chain([pool]).collect();
        let call = |to, call: Words| {
            let block = format!("{head:#x}");
            Request::node(
                &self.config,
                "eth_call",
                json!([{ "to": to, "data": call.hex() }, block]),
            )
        };
        let logs = |first: u64| {
            let last = first.saturating_add(u64::from(log_range.get()) - 1).min(head);
            let filter = json!({
                "address": pools,
                "fromBlock": format!("{first:#x}"),
                "toBlock": format!("{last:#x}"),
            });
            Request::node(&self.config, "eth_getLogs", json!([filter]))
        };
        [
            call(pool, Words::call("currentRoot()")),
            call(pool, Words::call("currentTreeSize()")),
            call(entrypoint, Words::call("latestRoot()")),
            call(entrypoint, Words::call("assetConfig(address)").address(token)),
        ]
        .into_iter()
        .chain((from..=head).step_by(log_range.get() as usize).map(logs))
        .collect()
    }
}
