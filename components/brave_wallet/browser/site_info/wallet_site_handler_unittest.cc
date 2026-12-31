/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/site_info/wallet_site_handler.h"

#include <memory>
#include <string_view>

#include "base/files/scoped_temp_dir.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "base/time/time.h"
#include "brave/components/brave_wallet/browser/blockchain_registry.h"
#include "brave/components/brave_wallet/common/wallet_site.mojom.h"
#include "components/history/core/browser/history_service.h"
#include "components/history/core/browser/history_types.h"
#include "components/history/core/test/history_service_test_util.h"
#include "mojo/public/cpp/bindings/remote.h"
#include "testing/gtest/include/gtest/gtest.h"
#include "url/gurl.h"

namespace brave_wallet {

namespace {

mojom::WalletSiteInfoPtr GetSiteInfo(history::HistoryService* history_service,
                                     std::string_view url) {
  mojo::Remote<mojom::WalletSiteHandler> remote;
  WalletSiteHandler handler(remote.BindNewPipeAndPassReceiver(),
                            history_service);
  base::test::TestFuture<mojom::WalletSiteInfoPtr> site_info;
  remote->GetSiteInfo(GURL(url), site_info.GetCallback());
  return site_info.Take();
}

}  // namespace

class WalletSiteHandlerTest : public testing::Test {
 public:
  void SetUp() override {
    ASSERT_TRUE(history_dir_.CreateUniqueTempDir());
    history_service_ = history::CreateHistoryService(history_dir_.GetPath(),
                                                     /*create_db=*/true);
    ASSERT_TRUE(history_service_);
    BlockchainRegistry::GetInstance()->UpdatePopularAppHosts(
        {"app.uniswap.org"});
  }

  void TearDown() override {
    BlockchainRegistry::GetInstance()->ResetForTesting();
  }

  history::HistoryService* history_service() { return history_service_.get(); }

  void VisitSite(std::string_view url, base::Time time) {
    history_service_->AddPage(GURL(url), time, history::SOURCE_BROWSED);
  }

 private:
  base::test::TaskEnvironment task_environment_;
  base::ScopedTempDir history_dir_;
  std::unique_ptr<history::HistoryService> history_service_;
};

TEST_F(WalletSiteHandlerTest, CountsVisitsOfAllPagesOfTheSite) {
  const base::Time first_visit_time =
      base::Time::Now().UTCMidnight() - base::Days(30);
  VisitSite("https://example.com/", first_visit_time);
  VisitSite("https://example.com/swap", first_visit_time + base::Days(1));
  VisitSite("https://other.example.com/", first_visit_time - base::Days(1));

  const auto site_info = GetSiteInfo(history_service(), "https://example.com");
  EXPECT_EQ(site_info->visit_count, 2u);
  EXPECT_EQ(site_info->first_visit_time, first_visit_time);
  EXPECT_FALSE(site_info->is_popular);
  EXPECT_FALSE(site_info->similar_host);
}

TEST_F(WalletSiteHandlerTest, NewSiteHasNoFirstVisit) {
  const auto site_info = GetSiteInfo(history_service(), "https://example.com");
  EXPECT_EQ(site_info->visit_count, 0u);
  EXPECT_FALSE(site_info->first_visit_time);
}

TEST_F(WalletSiteHandlerTest, ComparesHostWithPopularSites) {
  auto site_info = GetSiteInfo(history_service(), "https://app.uniswap.org");
  EXPECT_TRUE(site_info->is_popular);
  EXPECT_FALSE(site_info->similar_host);

  site_info = GetSiteInfo(history_service(), "https://app.unisvap.org");
  EXPECT_FALSE(site_info->is_popular);
  EXPECT_EQ(site_info->similar_host, "app.uniswap.org");
}

TEST_F(WalletSiteHandlerTest, AnswersWithoutHistory) {
  const auto site_info =
      GetSiteInfo(/*history_service=*/nullptr, "https://app.unisvap.org");
  EXPECT_EQ(site_info->similar_host, "app.uniswap.org");
  EXPECT_EQ(site_info->visit_count, 0u);
  EXPECT_FALSE(site_info->first_visit_time);
}

}  // namespace brave_wallet
