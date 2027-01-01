// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! The HTTP requests that the caller has to make and the answers to them.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::{json, value::RawValue, Value};

use crate::{Config, Error};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    pub method: &'static str,
    /// "node" stands for the wallet's own node for `chain_id`.
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chain_id: Option<String>,
    pub headers: BTreeMap<&'static str, String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
}

impl Request {
    pub(crate) fn get(url: String, header: (&'static str, String)) -> Self {
        Self { method: "GET", url, chain_id: None, headers: [header].into(), body: None }
    }

    pub(crate) fn post(url: String, body: &Value) -> Self {
        Self {
            method: "POST",
            url,
            chain_id: None,
            headers: [("Content-Type", "application/json".into())].into(),
            body: Some(body.to_string()),
        }
    }

    pub(crate) fn node(config: &Config, method: &str, params: Value) -> Self {
        let body = json!({ "jsonrpc": "2.0", "id": 1, "method": method, "params": params });
        Self { chain_id: Some(config.hex_chain_id()), ..Self::post("node".into(), &body) }
    }
}

/// The body of an answer, or `None` if the request failed.
pub(crate) type Answer<'a> = Option<&'a RawValue>;

/// Reads the result in an answer of the node.
pub(crate) fn node_result<'a, T: Deserialize<'a>>(answer: Answer<'a>) -> Result<T, Error> {
    #[derive(Deserialize)]
    struct NodeAnswer<T> {
        result: Option<T>,
        error: Option<Value>,
    }
    let answer: NodeAnswer<T> = serde_json::from_str(answer.ok_or(Error::MissingAnswer)?.get())?;
    answer.result.ok_or_else(|| Error::NodeError(answer.error.unwrap_or_default().to_string()))
}

/// A number as the node writes it, for example "0x1f".
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(try_from = "String")]
pub(crate) struct Quantity(pub u64);

impl TryFrom<String> for Quantity {
    type Error = Error;

    fn try_from(text: String) -> Result<Self, Error> {
        text.strip_prefix("0x")
            .and_then(|digits| u64::from_str_radix(digits, 16).ok())
            .map(Self)
            .ok_or(Error::InvalidNodeAnswer("number"))
    }
}
