/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SITE_INFO_POPULAR_SITE_UTILS_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SITE_INFO_POPULAR_SITE_UTILS_H_

#include <optional>
#include <string>
#include <string_view>

#include "base/containers/span.h"

namespace brave_wallet {

// Returns true if `host` has the same registrable domain as one of
// `popular_hosts`.
bool IsPopularHost(std::string_view host,
                   base::span<const std::string> popular_hosts);

// Returns the first of `popular_hosts` whose name `host` imitates, for example
// "app.uniswap.org" for "unisvap.org" and for "uniswap-airdrop.com". Returns
// nothing for a popular host, and for the same name with another ending.
std::optional<std::string> FindSimilarPopularHost(
    std::string_view host,
    base::span<const std::string> popular_hosts);

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SITE_INFO_POPULAR_SITE_UTILS_H_
