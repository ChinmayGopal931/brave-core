/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/privacy/wallet_tor_status.h"

#include "brave/components/brave_wallet/common/wallet_privacy.mojom.h"
#include "testing/gtest/include/gtest/gtest.h"

namespace brave_wallet {

using mojom::WalletTorStatus;

TEST(WalletTorStatusTest, IsUnavailableOrBlockedWhileTorIsDisabled) {
  // Disabling Tor doesn't stop it while it is in use.
  for (const bool is_tor_connected : {false, true}) {
    SCOPED_TRACE(is_tor_connected);
    EXPECT_EQ(GetWalletTorStatus(/*wallet_uses_tor=*/false,
                                 /*is_tor_enabled=*/false, is_tor_connected),
              WalletTorStatus::kUnavailable);
    EXPECT_EQ(GetWalletTorStatus(/*wallet_uses_tor=*/true,
                                 /*is_tor_enabled=*/false, is_tor_connected),
              WalletTorStatus::kBlocked);
  }
}

TEST(WalletTorStatusTest, IsOffWhileOnlyPrivateWindowsUseTor) {
  for (const bool is_tor_connected : {false, true}) {
    SCOPED_TRACE(is_tor_connected);
    EXPECT_EQ(GetWalletTorStatus(/*wallet_uses_tor=*/false,
                                 /*is_tor_enabled=*/true, is_tor_connected),
              WalletTorStatus::kOff);
  }
}

TEST(WalletTorStatusTest, ConnectsWhileWalletUsesTor) {
  EXPECT_EQ(GetWalletTorStatus(/*wallet_uses_tor=*/true,
                               /*is_tor_enabled=*/true,
                               /*is_tor_connected=*/false),
            WalletTorStatus::kConnecting);
  EXPECT_EQ(GetWalletTorStatus(/*wallet_uses_tor=*/true,
                               /*is_tor_enabled=*/true,
                               /*is_tor_connected=*/true),
            WalletTorStatus::kConnected);
}

}  // namespace brave_wallet
