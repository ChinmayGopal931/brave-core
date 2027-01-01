/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/privacy/request_account_finder.h"

#include <memory>
#include <optional>
#include <set>
#include <string>
#include <string_view>

#include "base/containers/span.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/string_util.h"
#include "base/test/scoped_feature_list.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "base/time/time.h"
#include "brave/components/brave_wallet/browser/eth_requests.h"
#include "brave/components/brave_wallet/browser/fil_requests.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/browser/solana_requests.h"
#include "brave/components/brave_wallet/browser/test_utils.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/features.h"
#include "components/prefs/testing_pref_service.h"
#include "components/sync_preferences/testing_pref_service_syncable.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/resource_request_body.h"
#include "testing/gmock/include/gmock/gmock.h"
#include "testing/gtest/include/gtest/gtest.h"
#include "url/gurl.h"

namespace brave_wallet {

using testing::ElementsAre;
using testing::IsEmpty;
using testing::UnorderedElementsAre;

namespace {

network::ResourceRequest MakeRequest(std::string_view body,
                                     const GURL& url = GURL()) {
  network::ResourceRequest request;
  request.url = url;
  if (!body.empty()) {
    request.request_body = network::ResourceRequestBody::CreateFromCopyOfBytes(
        base::as_byte_span(body));
  }
  return request;
}

}  // namespace

TEST(GetTransactionKeyTest, KnowsRequestsAboutTransactions) {
  for (const auto& body : {eth::GetSendRawTransactionPayload("0x1"),
                           eth::GetTransactionReceiptPayload("0x1"),
                           fil::getSendTransaction("{}").value_or(""),
                           fil::getStateSearchMsgLimited("cid", 1),
                           solana::getFeeForMessage("message"),
                           solana::getSignatureStatuses({"signature"}),
                           solana::getTokenAccountBalance("account"),
                           solana::sendTransaction("transaction", std::nullopt),
                           solana::simulateTransaction("transaction")}) {
    EXPECT_TRUE(GetTransactionKey(MakeRequest(body))) << body;
  }
  for (const char* url :
       {"https://server.test/tx", "https://server.test/tx/submit",
        "https://server.test/cash.z.wallet.sdk.rpc.CompactTxStreamer/"
        "GetTransaction"}) {
    EXPECT_TRUE(GetTransactionKey(MakeRequest("", GURL(url)))) << url;
  }
}

TEST(GetTransactionKeyTest, KnowsOtherRequests) {
  for (const auto& body :
       {eth::GetTransactionCountPayload("0x1", "latest"),
        solana::getAccountInfo("account"), solana::getLatestBlockhash()}) {
    EXPECT_FALSE(GetTransactionKey(MakeRequest(body))) << body;
  }
}

class RequestAccountFinderTest : public testing::Test {
 public:
  RequestAccountFinderTest() {
    feature_list_.InitWithFeatures({features::kBraveWalletBitcoinFeature,
                                    features::kBraveWalletCardanoFeature,
                                    features::kBraveWalletPolkadotFeature,
                                    features::kBraveWalletZCashFeature},
                                   {});
    RegisterProfilePrefs(prefs_.registry());
    RegisterProfilePrefsForMigration(prefs_.registry());
    RegisterLocalStatePrefs(local_state_.registry());
    keyring_service_ = std::make_unique<KeyringService>(
        /*json_rpc_service=*/nullptr, &prefs_, &local_state_);
    account_utils().CreateWallet(kMnemonicDivideCruise, kTestWalletPassword);
  }

  KeyringService& keyring_service() { return *keyring_service_; }
  AccountUtils account_utils() { return AccountUtils(keyring_service_.get()); }

  std::string GetNextBtcAddress(const mojom::AccountIdPtr& account_id) {
    return keyring_service_->GetBitcoinAccountInfo(account_id)
        ->next_receive_address->address_string;
  }

  std::set<std::string> FindAccounts(std::string_view body,
                                     const GURL& url = GURL()) {
    return finder_.FindAccounts(MakeRequest(body, url), *keyring_service_);
  }

  void WaitUntilAddressesAreOld() {
    task_environment_.FastForwardBy(base::Seconds(10));
  }

 private:
  base::test::ScopedFeatureList feature_list_;
  base::test::TaskEnvironment task_environment_{
      base::test::TaskEnvironment::TimeSource::MOCK_TIME};
  sync_preferences::TestingPrefServiceSyncable prefs_;
  TestingPrefServiceSimple local_state_;
  std::unique_ptr<KeyringService> keyring_service_;
  RequestAccountFinder finder_;
};

TEST_F(RequestAccountFinderTest, FindsHexAddressInEveryNotation) {
  const auto account = account_utils().EnsureEthAccount(0);
  const std::string lower_case_address = base::ToLowerASCII(account->address);
  const auto is_account = ElementsAre(account->account_id->unique_key);

  EXPECT_THAT(FindAccounts(account->address), is_account);
  EXPECT_THAT(FindAccounts(lower_case_address), is_account);
  EXPECT_THAT(FindAccounts(base::StrCat({"0x70a08231", std::string(24, '0'),
                                         lower_case_address.substr(2)})),
              is_account);
  EXPECT_THAT(
      FindAccounts("", GURL(base::StrCat({"https://server.test/?address=",
                                          account->address}))),
      is_account);
}

TEST_F(RequestAccountFinderTest, FindsAddressesOfAllCoins) {
  const auto sol_account = account_utils().EnsureSolAccount(0);
  EXPECT_THAT(FindAccounts(sol_account->address),
              ElementsAre(sol_account->account_id->unique_key));

  const auto btc_account = account_utils().EnsureBtcAccount(0);
  EXPECT_THAT(FindAccounts(GetNextBtcAddress(btc_account->account_id)),
              ElementsAre(btc_account->account_id->unique_key));

  const auto zec_account = account_utils().EnsureZecAccount(0);
  const auto zec_account_info =
      keyring_service().GetZCashAccountInfo(zec_account->account_id);
  ASSERT_TRUE(zec_account_info);
  EXPECT_THAT(
      FindAccounts(
          zec_account_info->next_transparent_receive_address->address_string),
      ElementsAre(zec_account->account_id->unique_key));

  const auto ada_account = account_utils().EnsureAdaAccount(0);
  const auto ada_addresses =
      keyring_service().GetCardanoAddresses(ada_account->account_id);
  ASSERT_TRUE(ada_addresses);
  EXPECT_THAT(FindAccounts(ada_addresses->front()->address_string),
              ElementsAre(ada_account->account_id->unique_key));

  const auto dot_account = account_utils().EnsureDotAccount(0);
  const auto dot_public_key =
      keyring_service().GetPolkadotPubKey(dot_account->account_id);
  ASSERT_TRUE(dot_public_key);
  EXPECT_THAT(FindAccounts(base::HexEncodeLower(*dot_public_key)),
              ElementsAre(dot_account->account_id->unique_key));
}

TEST_F(RequestAccountFinderTest, FindsAllAccountsOfRequest) {
  const auto account = account_utils().EnsureEthAccount(0);
  const auto other_account = account_utils().EnsureEthAccount(1);
  EXPECT_THAT(FindAccounts(base::StrCat(
                  {account->address, ",", other_account->address})),
              UnorderedElementsAre(account->account_id->unique_key,
                                   other_account->account_id->unique_key));

  EXPECT_THAT(FindAccounts("no address"), IsEmpty());
}

TEST_F(RequestAccountFinderTest, FindsAccountThatReplacesAnother) {
  const auto account = account_utils().EnsureEthAccount(1);
  EXPECT_THAT(FindAccounts(account->address),
              ElementsAre(account->account_id->unique_key));

  base::test::TestFuture<bool> is_hidden;
  keyring_service().AddHiddenAccount(account->account_id->Clone(),
                                     is_hidden.GetCallback());
  ASSERT_TRUE(is_hidden.Get());
  base::test::TestFuture<mojom::AccountInfoPtr> new_account;
  keyring_service().ImportEthereumAccount(
      "new account", base::StrCat({std::string(63, '0'), "1"}),
      new_account.GetCallback());
  ASSERT_TRUE(new_account.Get());
  EXPECT_THAT(FindAccounts(new_account.Get()->address),
              ElementsAre(new_account.Get()->account_id->unique_key));
  EXPECT_THAT(FindAccounts(account->address), IsEmpty());
}

TEST_F(RequestAccountFinderTest, FindsNewAddressOfAccount) {
  const auto account = account_utils().EnsureBtcAccount(0);
  EXPECT_THAT(FindAccounts(GetNextBtcAddress(account->account_id)),
              ElementsAre(account->account_id->unique_key));

  keyring_service().UpdateNextUnusedAddressForBitcoinAccount(
      account->account_id, /*next_receive_index=*/1,
      /*next_change_index=*/std::nullopt);
  WaitUntilAddressesAreOld();
  EXPECT_THAT(FindAccounts(GetNextBtcAddress(account->account_id)),
              ElementsAre(account->account_id->unique_key));
}

TEST_F(RequestAccountFinderTest, FindsAddressesThatNeedUnlockedWallet) {
  const auto account = account_utils().EnsureBtcAccount(0);
  const std::string address = GetNextBtcAddress(account->account_id);

  keyring_service().Lock();
  EXPECT_THAT(FindAccounts(address), IsEmpty());
  ASSERT_TRUE(keyring_service().UnlockSync(kTestWalletPassword));
  EXPECT_THAT(FindAccounts(address),
              ElementsAre(account->account_id->unique_key));

  keyring_service().Lock();
  WaitUntilAddressesAreOld();
  EXPECT_THAT(FindAccounts(address),
              ElementsAre(account->account_id->unique_key));
}

TEST_F(RequestAccountFinderTest, FindsAddressesOfNextWallet) {
  const auto account = account_utils().EnsureBtcAccount(0);
  const std::string address = GetNextBtcAddress(account->account_id);
  EXPECT_THAT(FindAccounts(address),
              ElementsAre(account->account_id->unique_key));

  keyring_service().Reset();
  EXPECT_THAT(FindAccounts(address), IsEmpty());

  account_utils().CreateWallet(kMnemonicDripCaution, kTestWalletPassword);
  const auto new_account = account_utils().EnsureBtcAccount(0);
  EXPECT_THAT(FindAccounts(GetNextBtcAddress(new_account->account_id)),
              ElementsAre(new_account->account_id->unique_key));
  EXPECT_THAT(FindAccounts(address), IsEmpty());
}

}  // namespace brave_wallet
