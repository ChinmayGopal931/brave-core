/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_WALLET_LIBRARY_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_WALLET_LIBRARY_H_

#include <cstdint>

#include "base/containers/span.h"
#include "base/threading/sequence_bound.h"

namespace base {
class FilePath;
}  // namespace base

namespace brave_wallet {

class ShieldedWallet;

// Loads the library of //brave/extras/private-usdc from `dir` and gives it
// `key`, see `KeyringService::privacy_pools_key`. It gets its own sequence,
// because a proof takes seconds. All calls fail if the library can't be used.
base::SequenceBound<ShieldedWallet> LoadShieldedWallet(
    const base::FilePath& dir,
    base::span<const uint8_t> key);

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_WALLET_LIBRARY_H_
