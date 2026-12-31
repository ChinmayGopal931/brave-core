// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

#include "brave/ios/browser/ui/webui/brave_wallet/wallet_image_source.h"

namespace brave_wallet {

std::string WalletImageSource::GetSource() const {
  return "wallet-image";
}

std::string UntrustedWalletImageSource::GetSource() const {
  return "chrome-untrusted://wallet-image/";
}

}  // namespace brave_wallet
