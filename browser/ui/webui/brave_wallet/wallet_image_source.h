/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_IMAGE_SOURCE_H_
#define BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_IMAGE_SOURCE_H_

#include <string>

#include "chrome/browser/ui/webui/sanitized_image/sanitized_image_source.h"
#include "content/public/browser/url_data_source.h"
#include "content/public/browser/web_contents.h"
#include "url/gurl.h"

class Profile;

namespace brave_wallet {

// The chrome://image of the wallet: loads pictures of coins and NFTs with the
// URL loader factory of the wallet, so that they go through Tor as well.
class WalletImageSource : public SanitizedImageSource {
 public:
  WalletImageSource(Profile* profile, bool serve_untrusted);

  WalletImageSource(const WalletImageSource&) = delete;
  WalletImageSource& operator=(const WalletImageSource&) = delete;

  ~WalletImageSource() override;

  // SanitizedImageSource:
  std::string GetSource() override;
  void StartDataRequest(
      const GURL& url,
      const content::WebContents::Getter& wc_getter,
      content::URLDataSource::GotDataCallback callback) override;
  std::string GetAccessControlAllowOriginForOrigin(
      const std::string& origin) override;

 private:
  const bool serve_untrusted_;
};

}  // namespace brave_wallet

#endif  // BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_IMAGE_SOURCE_H_
