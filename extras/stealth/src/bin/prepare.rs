// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use std::io::{stdin, Read};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut code = String::new();
    stdin().take(4096).read_to_string(&mut code)?;
    if code.len() == 4096 {
        return Err("Expected one stealth ID on standard input".into());
    }
    let (address, announcement) = wallet_stealth::prepare_payment(code.trim())
        .ok_or("Expected a scheme 3 stealth ID for Ethereum or Sepolia")?;
    println!(
        "{}",
        serde_json::to_string_pretty(&serde_json::json!({
            "chainId": announcement.chain_id,
            "announceFirst": announcement,
            "payAfterConfirmation": address.to_checksum(None),
        }))?
    );
    Ok(())
}
