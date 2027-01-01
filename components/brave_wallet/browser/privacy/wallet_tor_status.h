/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_PRIVACY_WALLET_TOR_STATUS_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_PRIVACY_WALLET_TOR_STATUS_H_

#include "brave/components/brave_wallet/common/wallet_privacy.mojom-forward.h"

class PrefService;

namespace brave_wallet {

// Whether the wallet's requests go through Tor or fail.
bool IsTorRequired(const PrefService& profile_prefs);

// The wallet shares Tor with the browser's private windows, so it can be
// enabled and connected although the wallet doesn't use it.
mojom::WalletTorStatus GetWalletTorStatus(bool wallet_uses_tor,
                                          bool is_tor_enabled,
                                          bool is_tor_connected);

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_PRIVACY_WALLET_TOR_STATUS_H_
