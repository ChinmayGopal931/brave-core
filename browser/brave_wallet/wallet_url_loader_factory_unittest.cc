/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/browser/brave_wallet/wallet_url_loader_factory.h"

#include <cstddef>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "base/functional/bind.h"
#include "base/memory/raw_ptr.h"
#include "base/memory/scoped_refptr.h"
#include "base/strings/strcat.h"
#include "base/test/bind.h"
#include "base/test/run_until.h"
#include "base/test/test_future.h"
#include "base/time/time.h"
#include "brave/browser/brave_wallet/brave_wallet_service_factory.h"
#include "brave/components/brave_wallet/browser/brave_wallet_service.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/browser/test_utils.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/wallet_privacy.mojom.h"
#include "brave/components/tor/buildflags/buildflags.h"
#include "chrome/test/base/testing_browser_process.h"
#include "chrome/test/base/testing_profile.h"
#include "chrome/test/base/testing_profile_manager.h"
#include "components/prefs/pref_service.h"
#include "content/public/browser/storage_partition.h"
#include "content/public/test/browser_task_environment.h"
#include "mojo/public/cpp/bindings/receiver.h"
#include "net/base/isolation_info.h"
#include "net/http/http_request_headers.h"
#include "net/traffic_annotation/network_traffic_annotation_test_helper.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/simple_url_loader.h"
#include "services/network/public/cpp/weak_wrapper_shared_url_loader_factory.h"
#include "services/network/public/mojom/fetch_api.mojom.h"
#include "services/network/public/mojom/network_context.mojom.h"
#include "services/network/test/test_network_context.h"
#include "services/network/test/test_url_loader_factory.h"
#include "testing/gmock/include/gmock/gmock.h"
#include "testing/gtest/include/gtest/gtest.h"
#include "url/gurl.h"

#if BUILDFLAG(ENABLE_TOR)
#include "brave/browser/tor/tor_profile_service_factory.h"
#include "brave/components/tor/mock_tor_launcher_factory.h"
#include "brave/components/tor/tor_launcher_factory.h"
#include "brave/components/tor/tor_launcher_observer.h"
#endif

namespace brave_wallet {

namespace {

constexpr char kServerUrl[] = "https://server.test/";
constexpr char kLocalhostUrl[] = "http://localhost:8545/";

// Answers all requests that are sent with the network of a profile.
class FakeProfileNetwork : public network::TestNetworkContext {
 public:
  explicit FakeProfileNetwork(Profile* profile) {
    url_loader_factory_.SetInterceptor(base::BindLambdaForTesting(
        [this](const network::ResourceRequest& request) {
          requests_.push_back(request);
          url_loader_factory_.AddResponse(request.url.spec(), "response");
        }));
    profile->GetDefaultStoragePartition()->SetNetworkContextForTesting(
        receiver_.BindNewPipeAndPassRemote());
  }

  const std::vector<network::ResourceRequest>& requests() const {
    return requests_;
  }

  // network::TestNetworkContext:
  void CreateURLLoaderFactory(
      mojo::PendingReceiver<network::mojom::URLLoaderFactory> receiver,
      network::mojom::URLLoaderFactoryParamsPtr params) override {
    url_loader_factory_.Clone(std::move(receiver));
  }

 private:
  std::vector<network::ResourceRequest> requests_;
  network::TestURLLoaderFactory url_loader_factory_;
  mojo::Receiver<network::mojom::NetworkContext> receiver_{this};
};

}  // namespace

class WalletURLLoaderFactoryUnitTest : public testing::Test {
 public:
  void SetUp() override {
    ASSERT_TRUE(profile_manager_.SetUp());
    profile_ = profile_manager_.CreateTestingProfile("TestProfile");
    network_ = std::make_unique<FakeProfileNetwork>(profile_);
    factory_ = WalletURLLoaderFactory::GetForProfile(profile_);

    wallet_service_ =
        BraveWalletServiceFactory::GetInstance()
            ->SetTestingSubclassFactoryAndUse<BraveWalletService>(
                profile_,
                base::BindLambdaForTesting(
                    [this](content::BrowserContext* context) {
                      return std::make_unique<BraveWalletService>(
                          service_url_loader_factory_.GetSafeWeakWrapper(),
                          TestBraveWalletServiceDelegate::Create(),
                          profile_->GetPrefs(),
                          TestingBrowserProcess::GetGlobal()->local_state());
                    }));
    AccountUtils account_utils(wallet_service_->keyring_service());
    account_utils.CreateWallet(kMnemonicDivideCruise, kTestWalletPassword);
    account_ = account_utils.EnsureEthAccount(0);
    other_account_ = account_utils.EnsureEthAccount(1);
  }

  TestingProfile* profile() { return profile_; }
  BraveWalletService* wallet_service() { return wallet_service_; }
  WalletURLLoaderFactory& factory() { return *factory_; }
  const FakeProfileNetwork& network() { return *network_; }
  const mojom::AccountInfo& account() { return *account_; }
  const mojom::AccountInfo& other_account() { return *other_account_; }

  // The request ends with the returned loader.
  std::unique_ptr<network::SimpleURLLoader> StartRequest(
      std::string_view url,
      std::string_view body,
      const net::IsolationInfo& isolation_info,
      network::SimpleURLLoader::BodyAsStringCallback callback) {
    auto request = std::make_unique<network::ResourceRequest>();
    request->url = GURL(url);
    request->method = net::HttpRequestHeaders::kPostMethod;
    if (!isolation_info.IsEmpty()) {
      request->trusted_params.emplace();
      request->trusted_params->isolation_info = isolation_info;
    }
    auto loader = network::SimpleURLLoader::Create(
        std::move(request), TRAFFIC_ANNOTATION_FOR_TESTS);
    loader->AttachStringForUpload(body);
    loader->DownloadToString(factory_.get(), std::move(callback),
                             /*max_body_size=*/1024);
    return loader;
  }

  // Returns whether there was an answer.
  bool SendRequest(
      std::string_view url,
      std::string_view body,
      const net::IsolationInfo& isolation_info = net::IsolationInfo()) {
    base::test::TestFuture<std::optional<std::string>> response;
    auto loader =
        StartRequest(url, body, isolation_info, response.GetCallback());
    return response.Get().has_value();
  }

  content::BrowserTaskEnvironment& task_environment() {
    return task_environment_;
  }

 private:
  content::BrowserTaskEnvironment task_environment_{
      base::test::TaskEnvironment::TimeSource::MOCK_TIME};
  // Receives the requests that the wallet sends by itself.
  network::TestURLLoaderFactory service_url_loader_factory_;
  TestingProfileManager profile_manager_{TestingBrowserProcess::GetGlobal()};
  raw_ptr<TestingProfile> profile_ = nullptr;
  std::unique_ptr<FakeProfileNetwork> network_;
  scoped_refptr<WalletURLLoaderFactory> factory_;
  raw_ptr<BraveWalletService> wallet_service_ = nullptr;
  mojom::AccountInfoPtr account_;
  mojom::AccountInfoPtr other_account_;
};

TEST_F(WalletURLLoaderFactoryUnitTest, RequestsAreDirectWithoutTor) {
  EXPECT_TRUE(SendRequest(kServerUrl, account().address));
  EXPECT_TRUE(SendRequest(kLocalhostUrl, account().address));

  ASSERT_EQ(network().requests().size(), 2u);
  for (const auto& request : network().requests()) {
    EXPECT_FALSE(request.trusted_params);
    EXPECT_EQ(request.redirect_mode, network::mojom::RedirectMode::kFollow);
  }
}

TEST_F(WalletURLLoaderFactoryUnitTest, LogCountsRequestsAndAccountsOfHosts) {
  const base::Time start_time = base::Time::Now();
  EXPECT_TRUE(SendRequest("https://server.test/one", account().address));
  EXPECT_TRUE(SendRequest(
      "https://server.test/both",
      base::StrCat({account().address, ",", other_account().address})));
  EXPECT_TRUE(SendRequest("https://other-server.test/", "no account"));
  EXPECT_TRUE(SendRequest(kLocalhostUrl, account().address));

  const auto logs = factory().GetServerLogs();
  ASSERT_EQ(logs.size(), 2u);

  EXPECT_EQ(logs[0]->host, "other-server.test");
  EXPECT_FALSE(logs[0]->used_tor);
  EXPECT_EQ(logs[0]->request_count, 1u);
  EXPECT_GE(logs[0]->last_request_time, logs[1]->last_request_time);
  EXPECT_THAT(logs[0]->accounts, testing::IsEmpty());

  EXPECT_EQ(logs[1]->host, "server.test");
  EXPECT_FALSE(logs[1]->used_tor);
  EXPECT_EQ(logs[1]->request_count, 2u);
  EXPECT_GE(logs[1]->last_request_time, start_time);
  EXPECT_THAT(logs[1]->accounts, testing::UnorderedElementsAre(
                                     account().account_id->unique_key,
                                     other_account().account_id->unique_key));
}

TEST_F(WalletURLLoaderFactoryUnitTest, ForgetsAccountsAfterWalletReset) {
  const std::string unique_key = account().account_id->unique_key;
  EXPECT_TRUE(SendRequest(kServerUrl, account().address));
  EXPECT_FALSE(factory().GetServerLogs().empty());
  const auto isolation_info = factory().GetIsolationInfo(unique_key);

  wallet_service()->Reset();
  EXPECT_TRUE(
      base::test::RunUntil([&] { return factory().GetServerLogs().empty(); }));
  EXPECT_FALSE(
      factory().GetIsolationInfo(unique_key).IsEqualForTesting(isolation_info));
}

TEST_F(WalletURLLoaderFactoryUnitTest,
       ForgetsAccountsAfterOtherWalletIsRestored) {
  const std::string unique_key = account().account_id->unique_key;
  EXPECT_TRUE(SendRequest(kServerUrl, account().address));
  EXPECT_FALSE(factory().GetServerLogs().empty());
  const auto isolation_info = factory().GetIsolationInfo(unique_key);

  ASSERT_TRUE(wallet_service()->keyring_service()->RestoreWalletSync(
      kMnemonicAbandonAbandon, kTestWalletPassword,
      /*is_legacy_eth_seed_format=*/false));
  EXPECT_TRUE(
      base::test::RunUntil([&] { return factory().GetServerLogs().empty(); }));
  EXPECT_FALSE(
      factory().GetIsolationInfo(unique_key).IsEqualForTesting(isolation_info));
}

#if BUILDFLAG(ENABLE_TOR)

class WalletURLLoaderFactoryTorUnitTest
    : public WalletURLLoaderFactoryUnitTest {
 public:
  void SetUp() override {
    testing::Mock::AllowLeak(&tor_launcher());
    EXPECT_CALL(tor_launcher(), IsTorConnected)
        .WillRepeatedly(testing::ReturnPointee(&is_tor_connected_));
    TorLauncherFactory::SetTorLauncherFactoryForTesting(&tor_launcher());
    ASSERT_NO_FATAL_FAILURE(WalletURLLoaderFactoryUnitTest::SetUp());
    profile()->GetPrefs()->SetBoolean(kBraveWalletUseTor, true);
    tor_network_ = std::make_unique<FakeProfileNetwork>(
        WalletURLLoaderFactory::GetTorProfile(profile()));
  }

  void TearDown() override {
    TorLauncherFactory::SetTorLauncherFactoryForTesting(nullptr);
    testing::Mock::VerifyAndClear(&tor_launcher());
  }

  const FakeProfileNetwork& tor_network() { return *tor_network_; }

  void SetTorConnected(bool is_connected) {
    is_tor_connected_ = is_connected;
    tor_launcher().NotifyObservers(
        base::BindLambdaForTesting([&](TorLauncherObserver& observer) {
          observer.OnTorCircuitEstablished(is_connected);
        }));
  }

  // Returns an empty isolation if there is no request with this index or if it
  // isn't isolated.
  net::IsolationInfo GetIsolationInfo(size_t index) {
    const auto& requests = tor_network().requests();
    if (index >= requests.size() || !requests[index].trusted_params) {
      return net::IsolationInfo();
    }
    return requests[index].trusted_params->isolation_info;
  }

 private:
  static MockTorLauncherFactory& tor_launcher() {
    return MockTorLauncherFactory::GetInstance();
  }

  bool is_tor_connected_ = true;
  std::unique_ptr<FakeProfileNetwork> tor_network_;
};

TEST_F(WalletURLLoaderFactoryTorUnitTest, RequestUsesTor) {
  EXPECT_TRUE(SendRequest(kServerUrl, account().address));

  EXPECT_EQ(tor_network().requests().size(), 1u);
  EXPECT_TRUE(network().requests().empty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest, RequestWaitsForTor) {
  SetTorConnected(false);
  base::test::TestFuture<std::optional<std::string>> response;
  auto loader = StartRequest(kServerUrl, account().address,
                             net::IsolationInfo(), response.GetCallback());
  task_environment().FastForwardBy(base::Seconds(30));
  EXPECT_FALSE(response.IsReady());
  EXPECT_TRUE(tor_network().requests().empty());
  EXPECT_TRUE(factory().GetServerLogs().empty());

  SetTorConnected(true);
  EXPECT_TRUE(response.Get().has_value());
  EXPECT_EQ(tor_network().requests().size(), 1u);
  EXPECT_TRUE(network().requests().empty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest,
       WaitingRequestIsDirectOnceTorIsTurnedOff) {
  SetTorConnected(false);
  base::test::TestFuture<std::optional<std::string>> response;
  auto loader = StartRequest(kServerUrl, account().address,
                             net::IsolationInfo(), response.GetCallback());

  profile()->GetPrefs()->SetBoolean(kBraveWalletUseTor, false);
  EXPECT_TRUE(response.Get().has_value());
  EXPECT_EQ(network().requests().size(), 1u);
  EXPECT_TRUE(tor_network().requests().empty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest,
       LockdownModeNeedsTorThoughItIsTurnedOff) {
  profile()->GetPrefs()->SetBoolean(kBraveWalletLockdownMode, true);
  profile()->GetPrefs()->SetBoolean(kBraveWalletUseTor, false);
  EXPECT_TRUE(SendRequest(kServerUrl, account().address));
  EXPECT_EQ(tor_network().requests().size(), 1u);

  TorProfileServiceFactory::SetTorDisabled(true);
  EXPECT_FALSE(SendRequest(kServerUrl, account().address));
  EXPECT_EQ(tor_network().requests().size(), 1u);
  EXPECT_TRUE(network().requests().empty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest,
       RequestWaitsInLockdownModeThoughTorIsTurnedOff) {
  SetTorConnected(false);
  profile()->GetPrefs()->SetBoolean(kBraveWalletLockdownMode, true);
  base::test::TestFuture<std::optional<std::string>> response;
  auto loader = StartRequest(kServerUrl, account().address,
                             net::IsolationInfo(), response.GetCallback());

  profile()->GetPrefs()->SetBoolean(kBraveWalletUseTor, false);
  task_environment().FastForwardBy(base::Seconds(30));
  EXPECT_FALSE(response.IsReady());

  SetTorConnected(true);
  EXPECT_TRUE(response.Get().has_value());
  EXPECT_EQ(tor_network().requests().size(), 1u);
  EXPECT_TRUE(network().requests().empty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest,
       WaitingRequestFailsIfTorDoesNotConnect) {
  SetTorConnected(false);
  base::test::TestFuture<std::optional<std::string>> response;
  auto loader = StartRequest(kServerUrl, account().address,
                             net::IsolationInfo(), response.GetCallback());

  task_environment().FastForwardBy(base::Minutes(1));
  EXPECT_FALSE(response.Get().has_value());

  // It isn't sent later either.
  SetTorConnected(true);
  EXPECT_TRUE(SendRequest(kServerUrl, "no account"));
  EXPECT_EQ(tor_network().requests().size(), 1u);
  EXPECT_TRUE(network().requests().empty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest, RequestFailsIfTorIsNotAvailable) {
  TorProfileServiceFactory::SetTorDisabled(true);
  EXPECT_FALSE(SendRequest(kServerUrl, account().address));

  EXPECT_TRUE(tor_network().requests().empty());
  EXPECT_TRUE(network().requests().empty());
  EXPECT_TRUE(factory().GetServerLogs().empty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest,
       RequestFailsWhileTorProfileIsDestroyed) {
  WalletURLLoaderFactory::GetTorProfile(profile())
      ->MaybeSendDestroyedNotification();
  EXPECT_FALSE(SendRequest(kServerUrl, account().address));

  EXPECT_TRUE(tor_network().requests().empty());
  EXPECT_TRUE(network().requests().empty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest,
       RequestToLocalhostIsDirectButCannotBeRedirected) {
  EXPECT_TRUE(SendRequest(kLocalhostUrl, account().address));

  EXPECT_TRUE(tor_network().requests().empty());
  ASSERT_EQ(network().requests().size(), 1u);
  EXPECT_EQ(network().requests()[0].redirect_mode,
            network::mojom::RedirectMode::kError);
  EXPECT_TRUE(factory().GetServerLogs().empty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest, RequestAboutOneAccountIsIsolated) {
  EXPECT_TRUE(SendRequest(kServerUrl, account().address));
  EXPECT_TRUE(SendRequest(kServerUrl, account().address));
  EXPECT_TRUE(SendRequest(kServerUrl, other_account().address));

  EXPECT_FALSE(GetIsolationInfo(0).IsEmpty());
  EXPECT_TRUE(GetIsolationInfo(0).IsEqualForTesting(
      factory().GetIsolationInfo(account().account_id->unique_key)));
  EXPECT_TRUE(GetIsolationInfo(0).IsEqualForTesting(GetIsolationInfo(1)));
  EXPECT_FALSE(GetIsolationInfo(2).IsEmpty());
  EXPECT_FALSE(GetIsolationInfo(0).IsEqualForTesting(GetIsolationInfo(2)));
}

TEST_F(WalletURLLoaderFactoryTorUnitTest, RequestAboutTransactionIsIsolated) {
  const std::string transaction =
      base::StrCat({"eth_sendRawTransaction to ", account().address});
  EXPECT_TRUE(SendRequest(kServerUrl, transaction));
  EXPECT_TRUE(SendRequest(kServerUrl, transaction));
  EXPECT_TRUE(SendRequest(kServerUrl, "eth_getTransactionReceipt"));

  EXPECT_FALSE(GetIsolationInfo(0).IsEmpty());
  EXPECT_TRUE(GetIsolationInfo(0).IsEqualForTesting(GetIsolationInfo(1)));
  EXPECT_FALSE(GetIsolationInfo(0).IsEqualForTesting(
      factory().GetIsolationInfo(account().account_id->unique_key)));
  EXPECT_FALSE(GetIsolationInfo(2).IsEmpty());
  EXPECT_FALSE(GetIsolationInfo(0).IsEqualForTesting(GetIsolationInfo(2)));
}

TEST_F(WalletURLLoaderFactoryTorUnitTest,
       RequestAboutNoneOrTwoAccountsIsNotIsolated) {
  EXPECT_TRUE(SendRequest(kServerUrl, "no account"));
  EXPECT_TRUE(SendRequest(kServerUrl, base::StrCat({account().address, ",",
                                                    other_account().address})));

  EXPECT_EQ(tor_network().requests().size(), 2u);
  EXPECT_TRUE(GetIsolationInfo(0).IsEmpty());
  EXPECT_TRUE(GetIsolationInfo(1).IsEmpty());
}

TEST_F(WalletURLLoaderFactoryTorUnitTest, RequestKeepsIsolationOfCaller) {
  const auto isolation_info =
      factory().GetIsolationInfo(other_account().account_id->unique_key);
  EXPECT_TRUE(SendRequest(kServerUrl, account().address, isolation_info));

  EXPECT_TRUE(GetIsolationInfo(0).IsEqualForTesting(isolation_info));
}

TEST_F(WalletURLLoaderFactoryTorUnitTest, LogTellsWhetherTorWasUsed) {
  EXPECT_TRUE(SendRequest(kServerUrl, account().address));
  profile()->GetPrefs()->SetBoolean(kBraveWalletUseTor, false);
  EXPECT_TRUE(SendRequest(kServerUrl, account().address));

  const auto logs = factory().GetServerLogs();
  ASSERT_EQ(logs.size(), 2u);
  EXPECT_FALSE(logs[0]->used_tor);
  EXPECT_EQ(logs[0]->request_count, 1u);
  EXPECT_TRUE(logs[1]->used_tor);
  EXPECT_EQ(logs[1]->request_count, 1u);
}

#endif  // BUILDFLAG(ENABLE_TOR)

}  // namespace brave_wallet
