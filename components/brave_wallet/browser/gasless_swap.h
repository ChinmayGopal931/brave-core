/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_GASLESS_SWAP_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_GASLESS_SWAP_H_

#include <optional>

#include "brave/components/brave_wallet/common/brave_wallet.mojom-forward.h"
#include "brave/components/brave_wallet/common/hash_utils.h"

namespace brave_wallet {

// In a gasless swap the user signs an order and a relayer sends the
// transaction. The relayer takes its costs out of the USDC the user sells.
//
// Returns the hash to sign for the order in `route`. The order comes from a
// server, so this returns nullopt unless it does exactly what the user has
// asked for in `params` and has seen in `route`.
std::optional<KeccakHashArray> GetGaslessSwapHashToSign(
    const mojom::SwapQuoteParams& params,
    const mojom::Gate3SwapRoute& route);

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_GASLESS_SWAP_H_
