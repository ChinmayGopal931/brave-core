/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/site_info/popular_site_utils.h"

#include <algorithm>
#include <cstddef>
#include <vector>

#include "base/containers/flat_set.h"
#include "base/strings/strcat.h"
#include "base/strings/string_split.h"
#include "base/strings/string_util.h"
#include "components/lookalikes/core/lookalike_url_util.h"
#include "components/url_formatter/url_formatter.h"
#include "net/base/registry_controlled_domains/registry_controlled_domain.h"

namespace brave_wallet {

namespace {

// Shorter names are too often similar by chance.
constexpr size_t kMinNameLength = 5;

std::string GetDomain(std::string_view host) {
  return net::registry_controlled_domains::GetDomainAndRegistry(
      host, net::registry_controlled_domains::INCLUDE_PRIVATE_REGISTRIES);
}

// Returns "uniswap" for "app.uniswap.org".
std::u16string GetName(std::string_view host) {
  const std::u16string domain =
      url_formatter::UnsafeIDNToUnicodeWithDetails(GetDomain(host)).result;
  return domain.substr(0, domain.find(u'.'));
}

// Returns ".uniswap.org.claim.com." for "uniswap.org-claim.com".
std::string GetLabels(std::string_view host) {
  std::string labels;
  base::ReplaceChars(host, "-", ".", &labels);
  return base::StrCat({".", labels, "."});
}

}  // namespace

bool IsPopularHost(std::string_view host,
                   base::span<const std::string> popular_hosts) {
  const std::string domain = GetDomain(host);
  return !domain.empty() &&
         std::ranges::contains(popular_hosts, domain, GetDomain);
}

std::optional<std::string> FindSimilarPopularHost(
    std::string_view host,
    base::span<const std::string> popular_hosts) {
  const std::u16string own_name = GetName(host);
  if (own_name.empty() || IsPopularHost(host, popular_hosts)) {
    return std::nullopt;
  }

  const std::string labels = GetLabels(host);
  // Anyone can get a name on a private registry, such as pages.dev.
  const bool has_own_domain =
      GetDomain(host) ==
      net::registry_controlled_domains::GetDomainAndRegistry(
          host, net::registry_controlled_domains::EXCLUDE_PRIVATE_REGISTRIES);
  // "uniswap", "airdrop" and "uniswap-airdrop" for "claim.uniswap-airdrop.com".
  std::vector<std::u16string> parts = base::SplitString(
      own_name, u"-", base::TRIM_WHITESPACE, base::SPLIT_WANT_NONEMPTY);
  parts.push_back(own_name);
  base::flat_set<std::string> skeletons;
  for (const auto& part : parts) {
    skeletons.insert_range(url_formatter::GetSkeletons(part));
  }

  for (const auto& popular_host : popular_hosts) {
    const std::string domain = GetDomain(popular_host);
    if (!domain.empty() && labels.contains(GetLabels(domain))) {
      return popular_host;
    }
    const std::u16string name = GetName(popular_host);
    // The same name with another ending can have the same owner, such as
    // curve.fi and curve.finance.
    if (name.size() < kMinNameLength || (has_own_domain && name == own_name)) {
      continue;
    }
    const bool has_typo = std::ranges::any_of(parts, [&](const auto& part) {
      return lookalikes::IsEditDistanceAtMostOne(part, name) ||
             lookalikes::HasOneCharacterSwap(part, name);
    });
    const bool looks_the_same = std::ranges::any_of(
        url_formatter::GetSkeletons(name),
        [&](const auto& skeleton) { return skeletons.contains(skeleton); });
    if (has_typo || looks_the_same) {
      return popular_host;
    }
  }
  return std::nullopt;
}

}  // namespace brave_wallet
