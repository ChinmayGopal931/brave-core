/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/site_info/popular_site_utils.h"

#include <algorithm>
#include <cstddef>
#include <vector>

#include "base/containers/extend.h"
#include "base/containers/flat_set.h"
#include "base/strings/string_split.h"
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

// Returns "claim", "uniswap", "airdrop" and "uniswap-airdrop" for
// "claim.uniswap-airdrop.com".
std::vector<std::u16string> GetNameParts(std::string_view host) {
  const std::string_view registry =
      net::registry_controlled_domains::GetCanonicalHostRegistry(
          host, net::registry_controlled_domains::INCLUDE_UNKNOWN_REGISTRIES,
          net::registry_controlled_domains::INCLUDE_PRIVATE_REGISTRIES)
          .value_or("");
  host.remove_suffix(registry.size());
  const std::u16string name =
      url_formatter::UnsafeIDNToUnicodeWithDetails(host).result;
  std::vector<std::u16string> parts = base::SplitString(
      name, u".-", base::TRIM_WHITESPACE, base::SPLIT_WANT_NONEMPTY);
  base::Extend(parts, base::SplitString(name, u".", base::TRIM_WHITESPACE,
                                        base::SPLIT_WANT_NONEMPTY));
  return parts;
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
  if (IsPopularHost(host, popular_hosts)) {
    return std::nullopt;
  }

  const std::vector<std::u16string> parts = GetNameParts(host);
  base::flat_set<std::string> skeletons;
  for (const auto& part : parts) {
    skeletons.insert_range(url_formatter::GetSkeletons(part));
  }

  for (const auto& popular_host : popular_hosts) {
    const std::u16string name = GetName(popular_host);
    if (name.size() < kMinNameLength) {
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
