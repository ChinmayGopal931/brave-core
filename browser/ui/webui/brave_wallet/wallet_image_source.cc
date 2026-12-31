/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/browser/ui/webui/brave_wallet/wallet_image_source.h"

#include <memory>
#include <utility>

#include "base/strings/strcat.h"
#include "brave/browser/brave_wallet/wallet_url_loader_factory.h"
#include "brave/components/brave_wallet/common/web_ui_constants.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/common/webui_url_constants.h"
#include "content/public/common/url_constants.h"
#include "url/url_constants.h"

namespace brave_wallet {

namespace {

constexpr char kWalletImageHost[] = "wallet-image";

}  // namespace

WalletImageSource::WalletImageSource(Profile* profile, bool serve_untrusted)
    : SanitizedImageSource(profile,
                           WalletURLLoaderFactory::GetForProfile(profile),
                           std::make_unique<DataDecoderDelegate>()),
      serve_untrusted_(serve_untrusted) {}

WalletImageSource::~WalletImageSource() = default;

std::string WalletImageSource::GetSource() {
  return serve_untrusted_ ? base::StrCat({content::kChromeUIUntrustedScheme,
                                          url::kStandardSchemeSeparator,
                                          kWalletImageHost, "/"})
                          : kWalletImageHost;
}

void WalletImageSource::StartDataRequest(
    const GURL& url,
    const content::WebContents::Getter& wc_getter,
    content::URLDataSource::GotDataCallback callback) {
  // The base class only accepts chrome://image.
  GURL::Replacements replacements;
  replacements.SetSchemeStr(content::kChromeUIScheme);
  replacements.SetHostStr(chrome::kChromeUIImageHost);
  SanitizedImageSource::StartDataRequest(url.ReplaceComponents(replacements),
                                         wc_getter, std::move(callback));
}

std::string WalletImageSource::GetAccessControlAllowOriginForOrigin(
    const std::string& origin) {
  const std::string origin_url = base::StrCat({origin, "/"});
  if (serve_untrusted_ &&
      (origin_url == kUntrustedMarketURL || origin_url == kUntrustedNftURL)) {
    return origin;
  }
  return SanitizedImageSource::GetAccessControlAllowOriginForOrigin(origin);
}

}  // namespace brave_wallet
