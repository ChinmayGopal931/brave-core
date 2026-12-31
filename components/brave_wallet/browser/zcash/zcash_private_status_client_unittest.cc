/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/zcash/zcash_private_status_client.h"

#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "base/memory/raw_ref.h"
#include "base/run_loop.h"
#include "base/task/sequenced_task_runner.h"
#include "base/test/bind.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "brave/components/brave_wallet/browser/zcash/zcash_rpc.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/services/brave_wallet/public/mojom/zcash_decoder.mojom.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/weak_wrapper_shared_url_loader_factory.h"
#include "services/network/test/test_url_loader_factory.h"
#include "services/network/test/test_utils.h"
#include "testing/gmock/include/gmock/gmock.h"
#include "testing/gtest/include/gtest/gtest.h"

namespace brave_wallet {

using testing::ElementsAre;
using testing::IsEmpty;

namespace {

constexpr char kInitUrl[] = "https://pir.example/init";
constexpr char kQueryUrl[] = "https://pir.example/query";
constexpr char kTxid[] = "0a0b";
constexpr uint32_t kEarliest = 100;
constexpr uint32_t kAnchor = 110;

using Status = ZCashPrivateStatusClient::Status;
using Answers = std::vector<std::optional<std::string>>;

// Goes through its steps, whatever the answers are, and fails without one.
class FakeLookup : public ZCashPirLookup {
 public:
  FakeLookup(std::vector<Step> steps, Answers* answers)
      : steps_(std::move(steps)), answers_(*answers) {}
  ~FakeLookup() override = default;

  std::optional<Step> Next(std::optional<std::string> answer) override {
    if (next_step_ > 0) {
      answers_->push_back(answer);
      if (!answer) {
        return std::nullopt;
      }
    }
    return next_step_ < steps_.size() ? std::optional(steps_[next_step_++])
                                      : std::nullopt;
  }

 private:
  const std::vector<Step> steps_;
  const raw_ref<Answers> answers_;
  size_t next_step_ = 0;
};

class FakeZCashRpc : public ZCashRpc {
 public:
  FakeZCashRpc() : ZCashRpc(nullptr, nullptr) {}
  ~FakeZCashRpc() override = default;

  void GetTreeState(const std::string& chain_id,
                    zcash::mojom::BlockIDPtr block_id,
                    GetTreeStateCallback callback) override {
    EXPECT_EQ(chain_id, mojom::kZCashMainnet);
    if (!hash) {
      std::move(callback).Run(base::unexpected("unknown block"));
      return;
    }
    auto tree_state = zcash::mojom::TreeState::New();
    tree_state->height = height.value_or(block_id->height);
    tree_state->hash = *hash;
    std::move(callback).Run(std::move(tree_state));
  }

  std::optional<std::string> hash = "hash";
  std::optional<uint32_t> height;
};

}  // namespace

class ZCashPrivateStatusClientUnitTest : public testing::Test {
 public:
  ZCashPrivateStatusClientUnitTest()
      : client_(rpc_,
                url_loader_factory_.GetSafeWeakWrapper(),
                base::BindLambdaForTesting(
                    [&](const std::string& txid, uint32_t earliest_height)
                        -> base::SequenceBound<ZCashPirLookup> {
                      EXPECT_EQ(txid, kTxid);
                      EXPECT_EQ(earliest_height, kEarliest);
                      ++lookup_count_;
                      return base::SequenceBound<FakeLookup>(
                          base::SequencedTaskRunner::GetCurrentDefault(),
                          steps_, &answers_);
                    })) {}

 protected:
  base::expected<Status, std::string> GetStatus() {
    base::test::TestFuture<base::expected<Status, std::string>> status;
    client_.GetStatus(kTxid, kEarliest, status.GetCallback());
    return status.Take();
  }

  base::test::TaskEnvironment task_environment_{
      base::test::TaskEnvironment::TimeSource::MOCK_TIME};
  network::TestURLLoaderFactory url_loader_factory_;
  FakeZCashRpc rpc_;
  std::vector<ZCashPirLookup::Step> steps_;
  Answers answers_;
  int lookup_count_ = 0;
  ZCashPrivateStatusClient client_;
};

TEST_F(ZCashPrivateStatusClientUnitTest, AsksInSteps) {
  steps_ = {ZCashPirLookup::Request{.url = kInitUrl, .max_bytes = 10},
            ZCashPirLookup::BlockHash{kAnchor},
            ZCashPirLookup::Request{
                .url = kQueryUrl, .body = "question", .max_bytes = 10},
            ZCashPirLookup::Mined{105}};
  url_loader_factory_.AddResponse(kInitUrl, "init");
  url_loader_factory_.AddResponse(kQueryUrl, "answer");
  std::vector<std::string> requests;
  url_loader_factory_.SetInterceptor(
      base::BindLambdaForTesting([&](const network::ResourceRequest& request) {
        EXPECT_EQ(request.credentials_mode,
                  network::mojom::CredentialsMode::kOmit);
        requests.push_back(request.method + " " + request.url.spec() + " " +
                           network::GetUploadData(request));
      }));

  const auto status = GetStatus();
  ASSERT_TRUE(status.has_value());
  EXPECT_EQ(status->mined_height, 105u);
  EXPECT_THAT(requests, ElementsAre("GET https://pir.example/init ",
                                    "POST https://pir.example/query question"));
  EXPECT_THAT(answers_, ElementsAre("init", "hash", "answer"));
  EXPECT_EQ(lookup_count_, 1);
}

TEST_F(ZCashPrivateStatusClientUnitTest, TellsWhatWasSearched) {
  steps_ = {ZCashPirLookup::NotFound{kAnchor}};
  const auto status = GetStatus();
  ASSERT_TRUE(status.has_value());
  EXPECT_EQ(status->mined_height, 0u);
  EXPECT_EQ(status->searched_height, kAnchor);
}

TEST_F(ZCashPrivateStatusClientUnitTest, TriesAgain) {
  steps_ = {ZCashPirLookup::BlockHash{kAnchor}, ZCashPirLookup::Mined{105}};
  rpc_.hash = std::nullopt;
  base::test::TestFuture<base::expected<Status, std::string>> status;
  client_.GetStatus(kTxid, kEarliest, status.GetCallback());
  task_environment_.FastForwardBy(base::Seconds(1));
  EXPECT_FALSE(status.IsReady());
  EXPECT_EQ(lookup_count_, 1);

  rpc_.hash = "hash";
  EXPECT_TRUE(status.Get().has_value());
  EXPECT_EQ(lookup_count_, 2);
}

TEST_F(ZCashPrivateStatusClientUnitTest, GivesUp) {
  const ZCashPirLookup::Request request{.url = kInitUrl, .max_bytes = 3};

  // The server doesn't answer.
  steps_ = {request, ZCashPirLookup::Mined{105}};
  url_loader_factory_.AddResponse(kInitUrl, "", net::HTTP_BAD_GATEWAY);
  EXPECT_FALSE(GetStatus().has_value());
  EXPECT_EQ(lookup_count_, 4);

  // Its answer is too long.
  url_loader_factory_.AddResponse(kInitUrl, "1234");
  EXPECT_FALSE(GetStatus().has_value());

  // The hash is for another block.
  steps_ = {ZCashPirLookup::BlockHash{kAnchor}, ZCashPirLookup::Mined{105}};
  rpc_.height = kAnchor + 1;
  EXPECT_FALSE(GetStatus().has_value());

  // The library can't be used.
  steps_ = {};
  EXPECT_FALSE(GetStatus().has_value());
}

TEST_F(ZCashPrivateStatusClientUnitTest, IsCovered) {
  EXPECT_TRUE(ZCashPrivateStatusClient::IsCovered(100, 99));
  EXPECT_TRUE(ZCashPrivateStatusClient::IsCovered(100, 4099));
  EXPECT_FALSE(ZCashPrivateStatusClient::IsCovered(100, 4100));
}

}  // namespace brave_wallet
