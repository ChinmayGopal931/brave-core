/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_balance_manager.h"

#include <algorithm>
#include <cstddef>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "base/containers/span.h"
#include "base/containers/to_vector.h"
#include "base/functional/callback_helpers.h"
#include "base/memory/raw_ref.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
#include "base/task/sequenced_task_runner.h"
#include "base/test/bind.h"
#include "base/test/run_until.h"
#include "base/test/scoped_command_line.h"
#include "base/test/scoped_feature_list.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "base/threading/sequence_bound.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/browser/network_manager.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_request_sender.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"
#include "brave/components/brave_wallet/browser/test_utils.h"
#include "brave/components/brave_wallet/common/features.h"
#include "brave/components/brave_wallet/common/switches.h"
#include "brave/components/brave_wallet/common/wallet_shield.mojom.h"
#include "components/sync_preferences/testing_pref_service_syncable.h"
#include "net/http/http_status_code.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/weak_wrapper_shared_url_loader_factory.h"
#include "services/network/test/test_url_loader_factory.h"
#include "services/network/test/test_utils.h"
#include "testing/gmock/include/gmock/gmock.h"
#include "testing/gtest/include/gtest/gtest.h"
#include "url/gurl.h"

namespace brave_wallet {

namespace {

using base::test::RunUntil;
using base::test::TestFuture;
using testing::ElementsAre;
using testing::IsEmpty;

constexpr char kReceiver[] = "0x1111111111111111111111111111111111111111";
constexpr char kOtherReceiver[] = "0x2222222222222222222222222222222222222222";
constexpr char kQuoteUrl[] = "https://relayer.example/quote";
constexpr char kRelayUrl[] = "https://relayer.example/request";

std::string SyncUrl(size_t index) {
  return base::StrCat({"https://node.example/", base::NumberToString(index)});
}

ShieldedRequest MakeRequest(std::string_view url, std::string body = {}) {
  ShieldedRequest request;
  request.method = "POST";
  request.url = GURL(url);
  request.body = std::move(body);
  return request;
}

ShieldedWallet::Requests MakeSyncRequests(size_t begin, size_t end) {
  ShieldedWallet::Requests requests;
  for (size_t i = begin; i < end; ++i) {
    requests.push_back(MakeRequest(SyncUrl(i)));
  }
  return requests;
}

// What a test tells a `FakeShieldedWallet` and learns from it.
struct FakeWalletState {
  // The requests that a sync needs, round after round.
  std::vector<ShieldedWallet::Requests> rounds;
  // The answers of all rounds, in the order of their requests.
  ShieldedWallet::Answers answers;
  int wallet_count = 0;
  int started_sync_count = 0;
  bool can_create_quote_request = true;
  bool can_create_payment = true;
};

// The amount of its balance is the number of complete syncs.
class FakeShieldedWallet : public ShieldedWallet {
 public:
  explicit FakeShieldedWallet(FakeWalletState* state) : state_(*state) {
    ++state_->wallet_count;
  }
  ~FakeShieldedWallet() override { --state_->wallet_count; }

  // ShieldedWallet:
  std::optional<Requests> StartSync() override {
    ++state_->started_sync_count;
    next_round_ = 0;
    return GetNextRound();
  }

  std::optional<Requests> ContinueSync(const Answers& answers) override {
    state_->answers.insert(state_->answers.end(), answers.begin(),
                           answers.end());
    if (std::ranges::any_of(answers,
                            [](const auto& answer) { return !answer; })) {
      return std::nullopt;
    }
    return GetNextRound();
  }

  mojom::ShieldedBalancePtr GetBalance() override {
    if (complete_sync_count_ == 0) {
      return nullptr;
    }
    auto balance = mojom::ShieldedBalance::New();
    balance->totals = mojom::ShieldedTotals::New(
        base::NumberToString(complete_sync_count_), "0");
    return balance;
  }

  std::vector<mojom::ShieldTransactionPtr> CreateDeposit(
      const std::string& amount) override {
    std::vector<mojom::ShieldTransactionPtr> transactions;
    transactions.push_back(
        mojom::ShieldTransaction::New(amount, std::vector<uint8_t>()));
    return transactions;
  }

  mojom::ShieldTransactionPtr CreateExit(uint32_t deposit) override {
    return mojom::ShieldTransaction::New(base::NumberToString(deposit),
                                         std::vector<uint8_t>());
  }

  std::optional<ShieldedRequest> CreateQuoteRequest(
      const std::string& to,
      const std::string& amount) override {
    if (!state_->can_create_quote_request) {
      return std::nullopt;
    }
    return MakeRequest(kQuoteUrl, to);
  }

  std::optional<PreparedShieldedPayment> CreatePayment(
      const std::string& to,
      const std::string& amount,
      const std::string& quote) override {
    if (!state_->can_create_payment) {
      return std::nullopt;
    }
    PreparedShieldedPayment prepared;
    prepared.payment = mojom::ShieldedPayment::New(amount, /*fee=*/quote);
    prepared.request = MakeRequest(kRelayUrl, to);
    return prepared;
  }

 private:
  Requests GetNextRound() {
    if (next_round_ == state_->rounds.size()) {
      ++complete_sync_count_;
      return {};
    }
    return state_->rounds[next_round_++];
  }

  const raw_ref<FakeWalletState> state_;
  size_t next_round_ = 0;
  int complete_sync_count_ = 0;
};

}  // namespace

class ShieldedBalanceManagerUnitTest : public testing::Test {
 public:
  void SetUp() override {
    command_line_.GetProcessCommandLine()->AppendSwitch(
        switches::kShieldLibraryDir);
    RegisterProfilePrefs(prefs_.registry());
    RegisterLocalStatePrefs(local_state_.registry());
    network_manager_ = std::make_unique<NetworkManager>(&prefs_);
    keyring_service_ =
        std::make_unique<KeyringService>(nullptr, &prefs_, &local_state_);
    AccountUtils(keyring_service_.get())
        .CreateWallet(kMnemonicDivideCruise, kTestWalletPassword);

    manager_ = std::make_unique<ShieldedBalanceManager>(
        *keyring_service_,
        std::make_unique<ShieldedRequestSender>(
            *network_manager_, url_loader_factory_.GetSafeWeakWrapper(),
            base::DoNothing()),
        base::BindLambdaForTesting([&](base::span<const uint8_t> key)
                                       -> base::SequenceBound<ShieldedWallet> {
          EXPECT_EQ(base::ToVector(key), keyring_service_->privacy_pools_key());
          return base::SequenceBound<FakeShieldedWallet>(
              base::SequencedTaskRunner::GetCurrentDefault(), &wallet_state_);
        }));
  }

 protected:
  std::string GetReadyBalance() {
    TestFuture<mojom::ShieldedBalancePtr> balance;
    manager_->GetBalance(balance.GetCallback());
    return balance.Get() && balance.Get()->totals ? balance.Get()->totals->ready
                                                  : "";
  }

  // Waits until `count` requests have no answer yet.
  [[nodiscard]] bool WaitForPendingRequests(size_t count) {
    return RunUntil([&] {
      return url_loader_factory_.pending_requests()->size() == count;
    });
  }

  void AnswerSyncRequests(size_t begin, size_t end) {
    for (size_t i = begin; i < end; ++i) {
      url_loader_factory_.AddResponse(SyncUrl(i), base::NumberToString(i));
    }
  }

  [[nodiscard]] bool PreparePayment(const std::string& to) {
    TestFuture<mojom::ShieldedPaymentPtr> payment;
    manager_->PreparePayment(to, "100", payment.GetCallback());
    EXPECT_TRUE(url_loader_factory_.SimulateResponseForPendingRequest(
        kQuoteUrl, "1", net::HTTP_OK,
        network::TestURLLoaderFactory::kWaitForRequest));
    return !!payment.Get();
  }

  base::test::TaskEnvironment task_environment_;
  base::test::ScopedFeatureList feature_list_{
      features::kBraveWalletPrivateBalanceFeature};
  base::test::ScopedCommandLine command_line_;
  sync_preferences::TestingPrefServiceSyncable prefs_;
  sync_preferences::TestingPrefServiceSyncable local_state_;
  network::TestURLLoaderFactory url_loader_factory_;
  FakeWalletState wallet_state_;
  std::unique_ptr<NetworkManager> network_manager_;
  std::unique_ptr<KeyringService> keyring_service_;
  std::unique_ptr<ShieldedBalanceManager> manager_;
};

TEST_F(ShieldedBalanceManagerUnitTest, GetsBalanceAfterAllRoundsOfSync) {
  wallet_state_.rounds = {MakeSyncRequests(0, 2), MakeSyncRequests(2, 3)};
  AnswerSyncRequests(0, 3);

  EXPECT_EQ(GetReadyBalance(), "1");
  EXPECT_THAT(wallet_state_.answers, ElementsAre("0", "1", "2"));
}

TEST_F(ShieldedBalanceManagerUnitTest, LimitsParallelRequests) {
  constexpr size_t kMaxParallelRequests = 50;
  wallet_state_.rounds = {MakeSyncRequests(0, 120)};
  TestFuture<mojom::ShieldedBalancePtr> balance;
  manager_->GetBalance(balance.GetCallback());

  for (size_t begin = 0; begin < 120; begin += kMaxParallelRequests) {
    const size_t end = std::min(begin + kMaxParallelRequests, size_t{120});
    ASSERT_TRUE(WaitForPendingRequests(end - begin));
    EXPECT_EQ(url_loader_factory_.total_requests(), end);
    // The last request gets the first answer.
    for (size_t i = end; i > begin; --i) {
      EXPECT_TRUE(url_loader_factory_.SimulateResponseForPendingRequest(
          SyncUrl(i - 1), base::NumberToString(i - 1)));
    }
  }

  ASSERT_TRUE(balance.Get());
  ASSERT_EQ(wallet_state_.answers.size(), 120u);
  for (size_t i = 0; i < 120; ++i) {
    EXPECT_EQ(wallet_state_.answers[i], base::NumberToString(i));
  }
}

TEST_F(ShieldedBalanceManagerUnitTest, StopsSyncAfterMissingAnswer) {
  EXPECT_EQ(GetReadyBalance(), "1");

  wallet_state_.rounds = {MakeSyncRequests(0, 120)};
  AnswerSyncRequests(0, 120);
  url_loader_factory_.AddResponse(SyncUrl(3), "",
                                  net::HTTP_INTERNAL_SERVER_ERROR);

  // Nobody should take the balance of the first sync for the current one.
  EXPECT_EQ(GetReadyBalance(), "");
  EXPECT_EQ(url_loader_factory_.total_requests(), 50u);
  EXPECT_THAT(wallet_state_.answers, IsEmpty());

  // The next sync starts from the beginning.
  AnswerSyncRequests(3, 4);
  EXPECT_EQ(GetReadyBalance(), "2");
}

TEST_F(ShieldedBalanceManagerUnitTest, WalletDecidesAboutLastMissingAnswer) {
  wallet_state_.rounds = {MakeSyncRequests(0, 2)};
  AnswerSyncRequests(1, 2);
  url_loader_factory_.AddResponse(SyncUrl(0), "", net::HTTP_NOT_FOUND);

  EXPECT_EQ(GetReadyBalance(), "");
  EXPECT_THAT(wallet_state_.answers, ElementsAre(std::nullopt, "1"));
}

TEST_F(ShieldedBalanceManagerUnitTest, OpenCallsShareSync) {
  wallet_state_.rounds = {MakeSyncRequests(0, 1)};
  TestFuture<mojom::ShieldedBalancePtr> balance;
  TestFuture<std::vector<mojom::ShieldTransactionPtr>> deposit;
  manager_->GetBalance(balance.GetCallback());
  manager_->CreateDeposit("100", deposit.GetCallback());
  AnswerSyncRequests(0, 1);

  ASSERT_TRUE(balance.Get());
  ASSERT_EQ(deposit.Get().size(), 1u);
  EXPECT_EQ(deposit.Get()[0]->to, "100");
  EXPECT_EQ(wallet_state_.started_sync_count, 1);
}

TEST_F(ShieldedBalanceManagerUnitTest, CreatesExitAfterSync) {
  TestFuture<mojom::ShieldTransactionPtr> exit;
  manager_->CreateExit(3, exit.GetCallback());
  ASSERT_TRUE(exit.Get());
  EXPECT_EQ(exit.Get()->to, "3");
  EXPECT_EQ(wallet_state_.started_sync_count, 1);
}

TEST_F(ShieldedBalanceManagerUnitTest, TransactionsNeedCompleteSync) {
  wallet_state_.rounds = {MakeSyncRequests(0, 1)};
  url_loader_factory_.AddResponse(SyncUrl(0), "", net::HTTP_NOT_FOUND);

  TestFuture<std::vector<mojom::ShieldTransactionPtr>> deposit;
  manager_->CreateDeposit("100", deposit.GetCallback());
  EXPECT_THAT(deposit.Get(), IsEmpty());

  TestFuture<mojom::ShieldTransactionPtr> exit;
  manager_->CreateExit(0, exit.GetCallback());
  EXPECT_FALSE(exit.Get());

  TestFuture<mojom::ShieldedPaymentPtr> payment;
  manager_->PreparePayment(kReceiver, "100", payment.GetCallback());
  EXPECT_FALSE(payment.Get());
}

TEST_F(ShieldedBalanceManagerUnitTest, AnswersIfPaymentCannotBePrepared) {
  wallet_state_.can_create_payment = false;
  EXPECT_FALSE(PreparePayment(kReceiver));

  TestFuture<mojom::ShieldedPaymentPtr> payment;
  manager_->PreparePayment(kReceiver, "100", payment.GetCallback());
  EXPECT_TRUE(url_loader_factory_.SimulateResponseForPendingRequest(
      kQuoteUrl, "", net::HTTP_BAD_GATEWAY,
      network::TestURLLoaderFactory::kWaitForRequest));
  EXPECT_FALSE(payment.Take());

  wallet_state_.can_create_quote_request = false;
  manager_->PreparePayment(kReceiver, "100", payment.GetCallback());
  EXPECT_FALSE(payment.Take());
}

TEST_F(ShieldedBalanceManagerUnitTest, LockDuringSyncAnswersOpenCalls) {
  wallet_state_.rounds = {MakeSyncRequests(0, 1)};
  TestFuture<mojom::ShieldedBalancePtr> balance;
  TestFuture<std::vector<mojom::ShieldTransactionPtr>> deposit;
  TestFuture<mojom::ShieldedPaymentPtr> payment;
  manager_->GetBalance(balance.GetCallback());
  manager_->CreateDeposit("100", deposit.GetCallback());
  manager_->PreparePayment(kReceiver, "100", payment.GetCallback());
  ASSERT_TRUE(WaitForPendingRequests(1));

  keyring_service_->Lock();
  EXPECT_FALSE(balance.Get());
  EXPECT_THAT(deposit.Get(), IsEmpty());
  EXPECT_FALSE(payment.Get());
  EXPECT_TRUE(RunUntil([&] { return wallet_state_.wallet_count == 0; }));

  // Nothing works until the user unlocks the wallet.
  EXPECT_EQ(GetReadyBalance(), "");
  EXPECT_EQ(wallet_state_.wallet_count, 0);

  AnswerSyncRequests(0, 1);
  ASSERT_TRUE(keyring_service_->UnlockSync(kTestWalletPassword));
  EXPECT_EQ(GetReadyBalance(), "1");
}

TEST_F(ShieldedBalanceManagerUnitTest, LockWhilePaymentWaitsForQuote) {
  TestFuture<mojom::ShieldedPaymentPtr> payment;
  manager_->PreparePayment(kReceiver, "100", payment.GetCallback());
  ASSERT_TRUE(WaitForPendingRequests(1));

  keyring_service_->Lock();
  EXPECT_FALSE(payment.Get());

  // The quote comes too late.
  ASSERT_TRUE(keyring_service_->UnlockSync(kTestWalletPassword));
  EXPECT_TRUE(
      url_loader_factory_.SimulateResponseForPendingRequest(kQuoteUrl, "1"));
  EXPECT_EQ(GetReadyBalance(), "1");
  TestFuture<bool> success;
  manager_->SendPayment(success.GetCallback());
  EXPECT_FALSE(success.Get());
}

TEST_F(ShieldedBalanceManagerUnitTest, LockForgetsPreparedPayment) {
  ASSERT_TRUE(PreparePayment(kReceiver));
  keyring_service_->Lock();
  ASSERT_TRUE(RunUntil([&] { return wallet_state_.wallet_count == 0; }));

  TestFuture<bool> success;
  manager_->SendPayment(success.GetCallback());
  EXPECT_FALSE(success.Get());
  // Only the one for the quote.
  EXPECT_EQ(url_loader_factory_.total_requests(), 1u);
}

TEST_F(ShieldedBalanceManagerUnitTest, WalletResetForgetsKey) {
  EXPECT_EQ(GetReadyBalance(), "1");
  keyring_service_->Reset();
  EXPECT_TRUE(RunUntil([&] { return wallet_state_.wallet_count == 0; }));
  EXPECT_EQ(GetReadyBalance(), "");
}

TEST_F(ShieldedBalanceManagerUnitTest, RestoredWalletReplacesKey) {
  EXPECT_EQ(GetReadyBalance(), "1");
  ASSERT_TRUE(keyring_service_->RestoreWalletSync(
      kMnemonicGalleryEqual, kTestWalletPassword,
      /*is_legacy_eth_seed_format=*/false));
  EXPECT_TRUE(RunUntil([&] { return wallet_state_.wallet_count == 0; }));
  EXPECT_EQ(GetReadyBalance(), "1");
}

TEST_F(ShieldedBalanceManagerUnitTest, NewPaymentReplacesOldOne) {
  TestFuture<mojom::ShieldedPaymentPtr> payment;
  manager_->PreparePayment(kReceiver, "100", payment.GetCallback());
  ASSERT_TRUE(WaitForPendingRequests(1));
  TestFuture<mojom::ShieldedPaymentPtr> other_payment;
  manager_->PreparePayment(kOtherReceiver, "200", other_payment.GetCallback());
  EXPECT_FALSE(payment.Get());
  ASSERT_TRUE(WaitForPendingRequests(2));

  // The quote of the old payment comes last.
  EXPECT_TRUE(url_loader_factory_.SimulateResponseForPendingRequest(
      kQuoteUrl, "2", net::HTTP_OK,
      network::TestURLLoaderFactory::kMostRecentMatch));
  ASSERT_TRUE(other_payment.Get());
  EXPECT_EQ(other_payment.Get()->receives, "200");
  EXPECT_EQ(other_payment.Get()->fee, "2");
  EXPECT_TRUE(
      url_loader_factory_.SimulateResponseForPendingRequest(kQuoteUrl, "1"));

  TestFuture<bool> success;
  manager_->SendPayment(success.GetCallback());
  ASSERT_TRUE(WaitForPendingRequests(1));
  const auto& request = url_loader_factory_.GetPendingRequest(0)->request;
  EXPECT_EQ(request.url, GURL(kRelayUrl));
  EXPECT_EQ(network::GetUploadData(request), kOtherReceiver);
  EXPECT_TRUE(url_loader_factory_.SimulateResponseForPendingRequest(
      kRelayUrl, R"({"success": true})"));
  EXPECT_TRUE(success.Get());
}

TEST_F(ShieldedBalanceManagerUnitTest, SendsPreparedPaymentOnce) {
  TestFuture<bool> success;
  manager_->SendPayment(success.GetCallback());
  EXPECT_FALSE(success.Take());

  ASSERT_TRUE(PreparePayment(kReceiver));
  url_loader_factory_.AddResponse(kRelayUrl, R"({"success": true})");
  manager_->SendPayment(success.GetCallback());
  EXPECT_TRUE(success.Take());

  manager_->SendPayment(success.GetCallback());
  EXPECT_FALSE(success.Take());
}

TEST_F(ShieldedBalanceManagerUnitTest, SentPaymentSurvivesLockAndClosedPage) {
  ASSERT_TRUE(PreparePayment(kReceiver));
  TestFuture<bool> success;
  manager_->SendPayment(success.GetCallback());
  ASSERT_TRUE(WaitForPendingRequests(1));

  keyring_service_->Lock();
  ASSERT_TRUE(RunUntil([&] { return wallet_state_.wallet_count == 0; }));
  manager_.reset();
  EXPECT_TRUE(url_loader_factory_.SimulateResponseForPendingRequest(
      kRelayUrl, R"({"success": true})"));
  EXPECT_TRUE(success.Get());
}

TEST_F(ShieldedBalanceManagerUnitTest, PaymentNeedsConfirmationOfRelayer) {
  for (const char* answer :
       {R"({"success": false})", R"({"success": "true"})", "{}", "true", ""}) {
    SCOPED_TRACE(answer);
    ASSERT_TRUE(PreparePayment(kReceiver));
    url_loader_factory_.AddResponse(kRelayUrl, answer);
    TestFuture<bool> success;
    manager_->SendPayment(success.GetCallback());
    EXPECT_FALSE(success.Get());
  }
}

}  // namespace brave_wallet
