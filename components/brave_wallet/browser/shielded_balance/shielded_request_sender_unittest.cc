/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_request_sender.h"

#include <memory>
#include <optional>
#include <string>

#include "base/test/bind.h"
#include "base/test/run_until.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "brave/components/brave_wallet/browser/network_manager.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/test_utils.h"
#include "components/sync_preferences/testing_pref_service_syncable.h"
#include "net/base/load_flags.h"
#include "net/http/http_status_code.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/weak_wrapper_shared_url_loader_factory.h"
#include "services/network/public/mojom/fetch_api.mojom.h"
#include "services/network/test/test_url_loader_factory.h"
#include "services/network/test/test_utils.h"
#include "testing/gtest/include/gtest/gtest.h"
#include "url/gurl.h"

namespace brave_wallet {

namespace {

constexpr char kNodeUrl[] = "https://node.example/";
constexpr char kServerUrl[] = "https://server.example/";
constexpr char kNodeBody[] =
    R"({"id": 1, "jsonrpc": "2.0", "method": "eth_blockNumber", "params": []})";
constexpr char kIsolationHeader[] = "X-Isolated-For-Test";

using AnswerFuture = base::test::TestFuture<std::optional<std::string>>;

}  // namespace

class ShieldedRequestSenderUnitTest : public testing::Test {
 public:
  void SetUp() override {
    RegisterProfilePrefs(prefs_.registry());
    network_manager_ = std::make_unique<NetworkManager>(&prefs_);
    network_manager_->SetNetworkURLForTesting(mojom::kMainnetChainId,
                                              GURL(kNodeUrl));
    sender_ = std::make_unique<ShieldedRequestSender>(
        *network_manager_, url_loader_factory_.GetSafeWeakWrapper(),
        base::BindLambdaForTesting([](network::ResourceRequest& request) {
          request.headers.SetHeader(kIsolationHeader, "true");
        }));
  }

 protected:
  // Sends `request` and returns it as the network gets it.
  const network::ResourceRequest& Send(const ShieldedRequest& request,
                                       AnswerFuture& answer) {
    sender_->Send(request, answer.GetCallback());
    EXPECT_TRUE(base::test::RunUntil(
        [&] { return url_loader_factory_.pending_requests()->size() == 1; }));
    return url_loader_factory_.GetPendingRequest(0)->request;
  }

  void ExpectPrivate(const network::ResourceRequest& request) {
    EXPECT_TRUE(request.headers.HasHeader(kIsolationHeader));
    EXPECT_EQ(request.credentials_mode, network::mojom::CredentialsMode::kOmit);
    EXPECT_EQ(request.load_flags, net::LOAD_DO_NOT_SAVE_COOKIES |
                                      net::LOAD_BYPASS_CACHE |
                                      net::LOAD_DISABLE_CACHE);
  }

  base::test::TaskEnvironment task_environment_;
  sync_preferences::TestingPrefServiceSyncable prefs_;
  network::TestURLLoaderFactory url_loader_factory_;
  std::unique_ptr<NetworkManager> network_manager_;
  std::unique_ptr<ShieldedRequestSender> sender_;
};

TEST_F(ShieldedRequestSenderUnitTest, SendsRequestToNode) {
  ShieldedRequest request;
  request.method = "POST";
  request.chain_id = mojom::kMainnetChainId;
  request.headers["Content-Type"] = "application/json";
  request.body = kNodeBody;

  AnswerFuture answer;
  const auto& sent = Send(request, answer);
  EXPECT_EQ(sent.url, GURL(kNodeUrl));
  EXPECT_EQ(sent.method, "POST");
  EXPECT_EQ(network::GetUploadData(sent), kNodeBody);
  EXPECT_EQ(sent.headers.GetHeader("Content-Type"), "application/json");
  EXPECT_EQ(sent.headers.GetHeader("X-Eth-Method"), "eth_blockNumber");
  EXPECT_EQ(sent.headers.GetHeader("X-Eth-Block"), "true");
  ExpectPrivate(sent);

  EXPECT_TRUE(url_loader_factory_.SimulateResponseForPendingRequest(
      kNodeUrl, "an answer"));
  EXPECT_EQ(answer.Get(), "an answer");
}

TEST_F(ShieldedRequestSenderUnitTest, UsesNodeOfNetwork) {
  constexpr char kSepoliaNodeUrl[] = "https://sepolia.example/";
  network_manager_->SetNetworkURLForTesting(mojom::kSepoliaChainId,
                                            GURL(kSepoliaNodeUrl));
  ShieldedRequest request;
  request.method = "POST";
  request.chain_id = mojom::kSepoliaChainId;
  AnswerFuture answer;
  EXPECT_EQ(Send(request, answer).url, GURL(kSepoliaNodeUrl));
}

TEST_F(ShieldedRequestSenderUnitTest, SendsRequestToServer) {
  ShieldedRequest request;
  request.method = "GET";
  request.url = GURL(kServerUrl);
  request.headers["X-Pool-Scope"] = "1";

  AnswerFuture answer;
  const auto& sent = Send(request, answer);
  EXPECT_EQ(sent.url, GURL(kServerUrl));
  EXPECT_EQ(sent.method, "GET");
  EXPECT_FALSE(sent.request_body);
  EXPECT_EQ(sent.headers.GetHeader("X-Pool-Scope"), "1");
  ExpectPrivate(sent);

  EXPECT_TRUE(url_loader_factory_.SimulateResponseForPendingRequest(
      kServerUrl, "an answer"));
  EXPECT_EQ(answer.Get(), "an answer");
}

TEST_F(ShieldedRequestSenderUnitTest, ServerGetsNoHeadersOfNode) {
  ShieldedRequest request;
  request.method = "POST";
  request.url = GURL(kServerUrl);
  request.body = kNodeBody;

  AnswerFuture answer;
  const auto& sent = Send(request, answer);
  EXPECT_EQ(network::GetUploadData(sent), kNodeBody);
  EXPECT_FALSE(sent.headers.HasHeader("X-Eth-Method"));
}

TEST_F(ShieldedRequestSenderUnitTest, FailedRequestHasNoAnswer) {
  ShieldedRequest request;
  request.method = "GET";
  request.url = GURL(kServerUrl);
  AnswerFuture answer;
  Send(request, answer);
  EXPECT_TRUE(url_loader_factory_.SimulateResponseForPendingRequest(
      kServerUrl, "an error page", net::HTTP_BAD_GATEWAY));
  EXPECT_EQ(answer.Get(), std::nullopt);
}

TEST_F(ShieldedRequestSenderUnitTest, NoRequestWithoutNode) {
  auto network =
      GetTestNetworkInfo1(mojom::kMainnetChainId, mojom::CoinType::ETH);
  network.rpc_endpoints = {GURL()};
  network_manager_->AddCustomNetwork(network);
  // The custom network only counts without the URL of the other tests.
  network_manager_->SetNetworkURLForTesting(mojom::kMainnetChainId, GURL());

  ShieldedRequest request;
  request.method = "POST";
  request.chain_id = mojom::kMainnetChainId;
  request.body = kNodeBody;
  AnswerFuture answer;
  sender_->Send(request, answer.GetCallback());
  EXPECT_FALSE(answer.IsReady());
  EXPECT_EQ(answer.Get(), std::nullopt);
  EXPECT_EQ(url_loader_factory_.total_requests(), 0u);
}

}  // namespace brave_wallet
