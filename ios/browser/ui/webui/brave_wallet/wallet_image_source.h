// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

#ifndef BRAVE_IOS_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_IMAGE_SOURCE_H_
#define BRAVE_IOS_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_IMAGE_SOURCE_H_

#include <string>

#include "brave/ios/browser/ui/webui/sanitized_image_source.h"
#include "brave/ios/browser/ui/webui/untrusted_sanitized_image_source.h"

namespace brave_wallet {

// The wallet pages load pictures from chrome://wallet-image. On desktop that
// source follows the Tor setting of the wallet, which doesn't exist on iOS.
class WalletImageSource : public SanitizedImageSource {
 public:
  using SanitizedImageSource::SanitizedImageSource;

  // SanitizedImageSource:
  std::string GetSource() const override;
};

// The same for chrome-untrusted:// pages.
class UntrustedWalletImageSource : public UntrustedSanitizedImageSource {
 public:
  using UntrustedSanitizedImageSource::UntrustedSanitizedImageSource;

  // UntrustedSanitizedImageSource:
  std::string GetSource() const override;
};

}  // namespace brave_wallet

#endif  // BRAVE_IOS_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_IMAGE_SOURCE_H_
