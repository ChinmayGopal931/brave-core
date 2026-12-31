/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/site_info/popular_site_utils.h"

#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "testing/gtest/include/gtest/gtest.h"
#include "url/gurl.h"

namespace brave_wallet {

class PopularSiteUtilsTest : public testing::Test {
 public:
  bool IsPopular(std::string_view host) {
    return IsPopularHost(host, popular_hosts_);
  }

  std::optional<std::string> FindSimilar(std::string_view host) {
    return FindSimilarPopularHost(host, popular_hosts_);
  }

 private:
  const std::vector<std::string> popular_hosts_ = {
      "app.aave.com", "app.uniswap.org", "gmonchain.vercel.app",
      "honey.land",   "metamask.io",
  };
};

TEST_F(PopularSiteUtilsTest, PopularHost) {
  for (const char* host : {"app.uniswap.org", "uniswap.org", "www.uniswap.org",
                           "aave.com", "gmonchain.vercel.app"}) {
    SCOPED_TRACE(host);
    EXPECT_TRUE(IsPopular(host));
    EXPECT_FALSE(FindSimilar(host));
  }
}

TEST_F(PopularSiteUtilsTest, NotPopularHost) {
  for (const char* host :
       {"uniswap.com", "uniswap.org.example.com", "example-uniswap.org",
        "example.vercel.app", "vercel.app", "org", "localhost", "127.0.0.1",
        "[::1]", ""}) {
    SCOPED_TRACE(host);
    EXPECT_FALSE(IsPopular(host));
  }
  // Hosts without a domain don't belong together.
  EXPECT_FALSE(
      IsPopularHost("localhost", std::vector<std::string>{"127.0.0.1"}));
}

TEST_F(PopularSiteUtilsTest, OneLetterIsDifferent) {
  for (const char* host : {"unisvap.org", "uniswapp.org", "unswap.org",
                           "uni-swap.org", "app.unisvap.org"}) {
    SCOPED_TRACE(host);
    EXPECT_EQ(FindSimilar(host), "app.uniswap.org");
  }
}

TEST_F(PopularSiteUtilsTest, TwoLettersAreSwapped) {
  EXPECT_EQ(FindSimilar("unisawp.org"), "app.uniswap.org");
  EXPECT_EQ(FindSimilar("app.uinswap.org"), "app.uniswap.org");
}

TEST_F(PopularSiteUtilsTest, LettersLookTheSame) {
  EXPECT_EQ(FindSimilar("rnetarnask.io"), "metamask.io");

  // The Cyrillic letters U+0456 and U+0430.
  std::string host = GURL("https://un\u0456sw\u0430p.org").GetHost();
  EXPECT_EQ(host, "xn--unswp-7ve7x.org");
  EXPECT_EQ(FindSimilar(host), "app.uniswap.org");

  // U+0131 is a letter that looks like two different letters.
  host = GURL("https://un\u0131sw\u0430p.org").GetHost();
  EXPECT_EQ(host, "xn--unswp-o4a584c.org");
  EXPECT_EQ(FindSimilar(host), "app.uniswap.org");
}

TEST_F(PopularSiteUtilsTest, NameIsPartOfAnotherName) {
  for (const char* host :
       {"uniswap-airdrop.com", "claim.uniswap-airdrop.com"}) {
    SCOPED_TRACE(host);
    EXPECT_EQ(FindSimilar(host), "app.uniswap.org");
  }
}

TEST_F(PopularSiteUtilsTest, DomainIsPartOfAnotherHost) {
  for (const char* host : {"uniswap.org.example.com", "uniswap.org-claim.com",
                           "app.uniswap-org.example.com"}) {
    SCOPED_TRACE(host);
    EXPECT_EQ(FindSimilar(host), "app.uniswap.org");
  }
  EXPECT_EQ(FindSimilar("aave.com.example.com"), "app.aave.com");
  // The name alone is often an everyday word or a partner.
  EXPECT_FALSE(FindSimilar("honey.example.com"));
  EXPECT_FALSE(FindSimilar("uniswap.example.com"));
}

TEST_F(PopularSiteUtilsTest, SameNameWithAnotherEnding) {
  EXPECT_FALSE(FindSimilar("uniswap.com"));
  EXPECT_FALSE(FindSimilar("app.uniswap.finance"));
  // Anyone can get these.
  EXPECT_EQ(FindSimilar("uniswap.vercel.app"), "app.uniswap.org");
  EXPECT_EQ(FindSimilar("uniswap.pages.dev"), "app.uniswap.org");
}

TEST_F(PopularSiteUtilsTest, ShortNamesAreNotCompared) {
  EXPECT_FALSE(FindSimilar("aave.org"));
  EXPECT_FALSE(FindSimilar("aeve.com"));
}

TEST_F(PopularSiteUtilsTest, NoSimilarHost) {
  // "money" is one letter away from "honey", but it is not a part of the name.
  for (const char* host : {"example.com", "example.money", "example.vercel.app",
                           "localhost", "127.0.0.1", "[::1]", ""}) {
    SCOPED_TRACE(host);
    EXPECT_FALSE(FindSimilar(host));
  }
  EXPECT_FALSE(FindSimilarPopularHost("unisvap.org", {}));
  EXPECT_FALSE(FindSimilarPopularHost("xn--unswp-7ve7x.org",
                                      std::vector<std::string>{"127.0.0.1"}));
}

}  // namespace brave_wallet
