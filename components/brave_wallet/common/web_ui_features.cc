/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/common/web_ui_features.h"

#include "brave/components/brave_wallet/common/common_utils.h"

namespace brave_wallet {

base::DictValue GetWebUIFeatures() {
  return base::DictValue()
      .Set("isEarnEnabled", IsEarnEnabled())
      .Set("isGaslessSwapEnabled", IsGaslessSwapEnabled())
      .Set("isPrivateBalanceEnabled", IsPrivateBalanceEnabled())
      .Set("isStealthReceiveEnabled", IsStealthReceiveEnabled())
      .Set("isTransactionPreviewEnabled", IsTransactionSimulationsEnabled())
      .Set("isStocksEnabled", IsStocksEnabled());
}

}  // namespace brave_wallet
