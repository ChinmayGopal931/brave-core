/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/privacy/wallet_tor_status.h"

#include "brave/components/brave_wallet/common/wallet_privacy.mojom.h"

namespace brave_wallet {

mojom::WalletTorStatus GetWalletTorStatus(bool wallet_uses_tor,
                                          bool is_tor_enabled,
                                          bool is_tor_connected) {
  if (!is_tor_enabled) {
    return wallet_uses_tor ? mojom::WalletTorStatus::kBlocked
                           : mojom::WalletTorStatus::kUnavailable;
  }
  if (!wallet_uses_tor) {
    return mojom::WalletTorStatus::kOff;
  }
  return is_tor_connected ? mojom::WalletTorStatus::kConnected
                          : mojom::WalletTorStatus::kConnecting;
}

}  // namespace brave_wallet
