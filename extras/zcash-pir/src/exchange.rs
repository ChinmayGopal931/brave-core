// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! Turns the requests of the PIR client into steps for the caller.

use std::{
    future::poll_fn,
    sync::{Arc, Mutex, MutexGuard, PoisonError},
    task::Poll,
};

use zakura_pir_client::status::{transport::Transport, Error, Hash};

use crate::{parse_hash, Step};

/// `None` if the caller has no answer.
pub type Answer = Option<Vec<u8>>;

#[derive(Default)]
struct State {
    step: Option<Step>,
    answer: Answer,
}

/// Only one step waits for an answer at a time.
#[derive(Clone, Default)]
pub struct Exchange(Arc<Mutex<State>>);

impl Exchange {
    fn state(&self) -> MutexGuard<'_, State> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn set_answer(&self, answer: Answer) {
        self.state().answer = answer;
    }

    pub fn take_step(&self) -> Option<Step> {
        self.state().step.take()
    }

    /// Hands `step` to the caller and waits for the answer.
    async fn ask(&self, step: Step) -> Result<Vec<u8>, Error> {
        let mut step = Some(step);
        poll_fn(|_| {
            let mut state = self.state();
            if let Some(step) = step.take() {
                state.step = Some(step);
                return Poll::Pending;
            }
            Poll::Ready(state.answer.take().ok_or(Error::Unavailable))
        })
        .await
    }

    pub async fn block_hash(&self, height: u32) -> Result<Hash, Error> {
        let text = self.ask(Step::BlockHash { height }).await?;
        std::str::from_utf8(&text).ok().and_then(parse_hash).ok_or(Error::Malformed)
    }

    async fn request(
        &self,
        url: &str,
        body: Option<Vec<u8>>,
        max_bytes: usize,
    ) -> Result<Vec<u8>, Error> {
        let answer = self
            .ask(Step::Request { url: url.to_owned(), body: body.map(hex::encode), max_bytes })
            .await?;
        if answer.len() > max_bytes {
            return Err(Error::Malformed);
        }
        Ok(answer)
    }
}

impl Transport for Exchange {
    async fn get(&self, url: &str, max_bytes: usize) -> Result<Vec<u8>, Error> {
        self.request(url, None, max_bytes).await
    }

    async fn post(&self, url: &str, body: Vec<u8>, max_bytes: usize) -> Result<Vec<u8>, Error> {
        self.request(url, Some(body), max_bytes).await
    }
}
