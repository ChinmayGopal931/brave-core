/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/gasless_swap.h"

#include <cstdint>
#include <memory>
#include <string>
#include <utility>

#include "base/functional/function_ref.h"
#include "base/strings/string_number_conversions.h"
#include "base/test/bind.h"
#include "base/test/scoped_feature_list.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "base/test/values_test_util.h"
#include "base/time/time.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/browser/swap_service.h"
#include "brave/components/brave_wallet/browser/test_utils.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/common_utils.h"
#include "brave/components/brave_wallet/common/features.h"
#include "brave/components/brave_wallet/common/hex_utils.h"
#include "components/grit/brave_components_strings.h"
#include "components/sync_preferences/testing_pref_service_syncable.h"
#include "net/http/http_status_code.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/weak_wrapper_shared_url_loader_factory.h"
#include "services/network/test/test_url_loader_factory.h"
#include "services/network/test/test_utils.h"
#include "testing/gtest/include/gtest/gtest.h"
#include "ui/base/l10n/l10n_util.h"

namespace brave_wallet {

namespace {

constexpr char kContract[] = "0xCF7bf5cEeE1088a15b2aCFEF8ED3EdDDD20819f3";
constexpr char kUsdc[] = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
// The first account of kMnemonicDivideCruise.
constexpr char kUser[] = "0xf81229FE54D8a20fBc1e1e2a3451D1c7489437Db";
constexpr char kOther[] = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
constexpr int64_t kDeadline = 4000000000;
// Worked out with Foundry's cast.
constexpr char kExpectedHash[] =
    "0xefa21d9ab4e2d33253b9c13360c681997997a7780d6bff401d1f8a109e4759d4";
constexpr char kExpectedSignature[] =
    "0x54f63c76f9c267240d1e6655eaef46e95a25344b247769e13622d1a245a1adf6196ee0ea"
    "284ddda4505621a3afcb869aa58b52230e3671bef6c2249c4821cebb1b";

using Order = mojom::Gate3SwapGaslessTransactionParams;
using Params = mojom::SwapQuoteParams;
using Route = mojom::Gate3SwapRoute;

mojom::SwapQuoteParamsPtr MakeParams() {
  auto account_id =
      MakeAccountId(mojom::CoinType::ETH, mojom::KeyringId::kDefault,
                    mojom::AccountKind::kDerived, kUser);
  auto params = mojom::SwapQuoteParams::New();
  params->from_account_id = account_id.Clone();
  params->from_chain_id = mojom::kMainnetChainId;
  params->from_token = kUsdc;
  params->from_amount = "100000000";
  params->to_account_id = std::move(account_id);
  params->to_chain_id = mojom::kMainnetChainId;
  params->slippage_percentage = "1";
  params->provider = mojom::SwapProvider::kGasless;
  return params;
}

mojom::Gate3SwapRoutePtr MakeRoute() {
  auto order = Order::New();
  order->chain =
      mojom::ChainId::New(mojom::CoinType::ETH, mojom::kMainnetChainId);
  order->contract = kContract;
  order->user = kUser;
  order->sell_token = kUsdc;
  order->sell_amount = "100000000";
  order->min_buy_amount = "62274768358103355";
  order->recipient = kUser;
  order->network_fee = "120000";
  order->swap_fee = "500000";
  order->deadline = base::NumberToString(kDeadline);
  order->salt = "0x" + std::string(64, '1');

  auto route = mojom::Gate3SwapRoute::New();
  route->provider = mojom::SwapProvider::kGasless;
  route->gasless = true;
  route->source_amount = order->sell_amount;
  route->destination_amount = "62900000000000000";
  route->destination_amount_min = order->min_buy_amount;
  route->network_fee =
      mojom::Gate3SwapNetworkFee::New(order->network_fee, 6, "USDC");
  route->transaction_params =
      mojom::Gate3SwapTransactionParamsUnion::NewGaslessTransactionParams(
          std::move(order));
  return route;
}

Order& GetOrder(Route& route) {
  return *route.transaction_params->get_gasless_transaction_params();
}

// Tells if the user would sign the order after `change` was made.
bool IsAccepted(base::FunctionRef<void(Params&, Route&, Order&)> change) {
  auto params = MakeParams();
  auto route = MakeRoute();
  change(*params, *route, GetOrder(*route));
  return GetGaslessSwapHashToSign(*params, *route).has_value();
}

}  // namespace

class GaslessSwapUnitTest : public testing::Test {
 public:
  GaslessSwapUnitTest() {
    task_environment_.AdvanceClock(
        base::Time::FromSecondsSinceUnixEpoch(kDeadline) - base::Minutes(10) -
        base::Time::Now());
    RegisterProfilePrefs(prefs_.registry());
    RegisterLocalStatePrefs(local_state_.registry());
    keyring_service_ =
        std::make_unique<KeyringService>(nullptr, &prefs_, &local_state_);
    swap_service_ = std::make_unique<SwapService>(
        url_loader_factory_.GetSafeWeakWrapper(), *keyring_service_);
  }

  void CreateWallet() {
    AccountUtils(keyring_service_.get())
        .CreateWallet(kMnemonicDivideCruise, kTestWalletPassword);
  }

  auto Submit(mojom::Gate3SwapRoutePtr route) {
    base::test::TestFuture<const std::string&, mojom::Gate3SwapErrorPtr,
                           const std::string&>
        future;
    swap_service_->SubmitGaslessSwap(MakeParams(), std::move(route),
                                     future.GetCallback());
    return future.Take();
  }

  void ExpectNothingIsSent() {
    url_loader_factory_.SetInterceptor(base::BindLambdaForTesting(
        [](const network::ResourceRequest&) { FAIL(); }));
  }

 protected:
  base::test::ScopedFeatureList feature_list_{
      features::kBraveWalletGaslessSwapFeature};
  base::test::TaskEnvironment task_environment_{
      base::test::TaskEnvironment::TimeSource::MOCK_TIME};
  sync_preferences::TestingPrefServiceSyncable prefs_;
  sync_preferences::TestingPrefServiceSyncable local_state_;
  network::TestURLLoaderFactory url_loader_factory_;
  std::unique_ptr<KeyringService> keyring_service_;
  std::unique_ptr<SwapService> swap_service_;
};

TEST_F(GaslessSwapUnitTest, GetGaslessSwapHashToSign) {
  auto hash = GetGaslessSwapHashToSign(*MakeParams(), *MakeRoute());
  ASSERT_TRUE(hash);
  EXPECT_EQ(ToHex(*hash), kExpectedHash);
}

TEST_F(GaslessSwapUnitTest, RejectsOrderTheUserHasNotAskedFor) {
  EXPECT_TRUE(IsAccepted([](Params&, Route&, Order&) {}));

  const std::pair<std::string Order::*, std::string> kOrderChanges[] = {
      {&Order::contract, kOther},       {&Order::user, kOther},
      {&Order::sell_token, kOther},     {&Order::sell_amount, "100000001"},
      {&Order::buy_token, kOther},      {&Order::min_buy_amount, "1"},
      {&Order::recipient, kOther},      {&Order::network_fee, "120001"},
      {&Order::swap_fee, "-1"},         {&Order::deadline, "3999990000"},
      {&Order::deadline, "4000010000"}, {&Order::salt, "0x11"},
  };
  for (const auto& [field, value] : kOrderChanges) {
    EXPECT_FALSE(IsAccepted([&](Params&, Route&, Order& order) {
      order.*field = value;
    })) << value;
  }

  const std::pair<std::string Params::*, std::string> kParamsChanges[] = {
      {&Params::from_chain_id, mojom::kBaseMainnetChainId},
      {&Params::from_token, kOther},
      {&Params::from_amount, "100000001"},
      {&Params::to_chain_id, mojom::kBaseMainnetChainId},
      {&Params::to_token, kOther},
  };
  for (const auto& [field, value] : kParamsChanges) {
    EXPECT_FALSE(IsAccepted([&](Params& params, Route&, Order&) {
      params.*field = value;
    })) << value;
  }

  // The user sees the amounts of the route.
  const std::pair<std::string Route::*, std::string> kRouteChanges[] = {
      {&Route::source_amount, "100000001"},
      {&Route::destination_amount_min, "62274768358103356"},
  };
  for (const auto& [field, value] : kRouteChanges) {
    EXPECT_FALSE(IsAccepted([&](Params&, Route& route, Order&) {
      route.*field = value;
    })) << value;
  }

  EXPECT_FALSE(IsAccepted([](Params&, Route&, Order& order) {
    order.chain->coin = mojom::CoinType::SOL;
  }));
  EXPECT_FALSE(IsAccepted([](Params&, Route&, Order& order) {
    order.chain->chain_id = mojom::kBaseMainnetChainId;
  }));
  // The fee would look smaller than it is.
  EXPECT_FALSE(IsAccepted(
      [](Params&, Route& route, Order&) { route.network_fee->decimals = 18; }));
  EXPECT_FALSE(IsAccepted([](Params&, Route& route, Order&) {
    route.network_fee->symbol = "ETH";
  }));
  EXPECT_FALSE(IsAccepted(
      [](Params&, Route& route, Order&) { route.network_fee = nullptr; }));
}

TEST_F(GaslessSwapUnitTest, RejectsRouteWithoutOrder) {
  auto route = MakeRoute();
  route->transaction_params = nullptr;
  EXPECT_FALSE(GetGaslessSwapHashToSign(*MakeParams(), *route));

  route->transaction_params =
      mojom::Gate3SwapTransactionParamsUnion::NewEvmTransactionParams(
          mojom::Gate3SwapEvmTransactionParams::New());
  EXPECT_FALSE(GetGaslessSwapHashToSign(*MakeParams(), *route));
}

TEST_F(GaslessSwapUnitTest, RejectsInvalidValues) {
  // The order has the same invalid value as `params` and `route`.
  EXPECT_FALSE(IsAccepted([](Params& params, Route&, Order& order) {
    order.user = params.from_account_id->address = "0x1";
  }));
  EXPECT_FALSE(IsAccepted([](Params& params, Route&, Order& order) {
    order.recipient = params.to_account_id->address = "0x1";
  }));
  EXPECT_FALSE(IsAccepted([](Params& params, Route&, Order& order) {
    order.buy_token = params.to_token = "0x1";
  }));
  EXPECT_FALSE(IsAccepted([](Params& params, Route& route, Order& order) {
    order.sell_amount = params.from_amount = route.source_amount = "one";
  }));
  EXPECT_FALSE(IsAccepted([](Params&, Route& route, Order& order) {
    order.min_buy_amount = route.destination_amount_min = "one";
  }));
  EXPECT_FALSE(IsAccepted([](Params&, Route& route, Order& order) {
    order.network_fee = route.network_fee->amount = "one";
  }));

  // Only the order has a deadline and a salt.
  EXPECT_FALSE(IsAccepted(
      [](Params&, Route&, Order& order) { order.deadline = "one"; }));
  EXPECT_FALSE(
      IsAccepted([](Params&, Route&, Order& order) { order.salt = "one"; }));
}

TEST_F(GaslessSwapUnitTest, RejectsTooMuchSlippage) {
  auto is_accepted = [](const std::string& slippage_percentage,
                        const std::string& destination_amount,
                        const std::string& min_buy_amount) {
    return IsAccepted([&](Params& params, Route& route, Order& order) {
      params.slippage_percentage = slippage_percentage;
      route.destination_amount = destination_amount;
      route.destination_amount_min = min_buy_amount;
      order.min_buy_amount = min_buy_amount;
    });
  };

  EXPECT_TRUE(is_accepted("1", "100000", "99000"));
  EXPECT_FALSE(is_accepted("1", "100000", "98999"));
  EXPECT_TRUE(is_accepted("0.5", "100000", "99500"));
  EXPECT_FALSE(is_accepted("0.5", "100000", "99499"));
  EXPECT_TRUE(is_accepted("0", "100000", "100000"));
  EXPECT_FALSE(is_accepted("0", "100000", "99999"));
  for (const char* exact : {"0.55", ".55", "0.5500000000000000"}) {
    EXPECT_TRUE(is_accepted(exact, "100000", "99450")) << exact;
    EXPECT_FALSE(is_accepted(exact, "100000", "99449")) << exact;
  }
  EXPECT_TRUE(is_accepted("0.5500000000000001", "100000", "99440"));
  EXPECT_FALSE(is_accepted("0.5500000000000001", "100000", "99439"));
  // Servers round to whole basis points.
  EXPECT_TRUE(is_accepted("0.555", "100000", "99440"));
  EXPECT_FALSE(is_accepted("0.555", "100000", "99439"));

  // The user has to receive something.
  EXPECT_TRUE(is_accepted("100", "100000", "1"));
  EXPECT_FALSE(is_accepted("100", "100000", "0"));

  // The route promises nothing here, so only the slippage can be wrong.
  for (const char* slippage_percentage :
       {"", ".", "-1", "101", "100.00001", "one", "0.5.5", "1e0", " 1",
        "1.0 "}) {
    EXPECT_FALSE(is_accepted(slippage_percentage, "0", "1"))
        << slippage_percentage;
  }
  EXPECT_FALSE(is_accepted("1", "", "100000"));
  // 99 % of this amount don't fit into 256 bits if it isn't divided first.
  EXPECT_FALSE(is_accepted(
      "1",
      "116961706300319389316738368695644351366939378450141983878239983846376898"
      "63",
      "100000"));
}

TEST_F(GaslessSwapUnitTest, RejectsTooHighFees) {
  EXPECT_TRUE(IsAccepted(
      [](Params&, Route&, Order& order) { order.swap_fee = "1000000"; }));
  EXPECT_FALSE(IsAccepted(
      [](Params&, Route&, Order& order) { order.swap_fee = "1000001"; }));

  // Nothing would be left to swap.
  EXPECT_FALSE(IsAccepted([](Params&, Route& route, Order& order) {
    order.network_fee = route.network_fee->amount = "99500000";
  }));
}

TEST_F(GaslessSwapUnitTest, SubmitGaslessSwap) {
  CreateWallet();

  std::string body;
  url_loader_factory_.SetInterceptor(
      base::BindLambdaForTesting([&](const network::ResourceRequest& request) {
        EXPECT_EQ(request.url, SwapService::GetGate3GaslessSwapURL());
        body = network::GetUploadData(request);
      }));
  url_loader_factory_.AddResponse(SwapService::GetGate3GaslessSwapURL().spec(),
                                  R"({"txHash": "0x123"})");

  auto [tx_hash, error, error_string] = Submit(MakeRoute());
  EXPECT_EQ(tx_hash, "0x123");
  EXPECT_FALSE(error);
  EXPECT_EQ(error_string, "");
  auto json = base::test::ParseJsonDict(body);
  EXPECT_EQ(json.FindStr("signature"), kExpectedSignature);
  EXPECT_EQ(json.FindStrByDottedPath("order.minBuyAmount"),
            "62274768358103355");
}

TEST_F(GaslessSwapUnitTest, ReturnsErrorOfServer) {
  CreateWallet();
  url_loader_factory_.AddResponse(
      SwapService::GetGate3GaslessSwapURL().spec(),
      R"({"message": "The network fee went up", "kind": "INVALID_REQUEST"})",
      net::HTTP_BAD_REQUEST);

  auto [tx_hash, error, error_string] = Submit(MakeRoute());
  EXPECT_EQ(tx_hash, "");
  ASSERT_TRUE(error);
  EXPECT_EQ(error->message, "The network fee went up");
  EXPECT_EQ(error_string, "");
}

TEST_F(GaslessSwapUnitTest, ReturnsErrorForUnexpectedResponse) {
  CreateWallet();
  url_loader_factory_.AddResponse(SwapService::GetGate3GaslessSwapURL().spec(),
                                  "{}");

  auto [tx_hash, error, error_string] = Submit(MakeRoute());
  EXPECT_EQ(tx_hash, "");
  EXPECT_FALSE(error);
  EXPECT_EQ(error_string, l10n_util::GetStringUTF8(IDS_WALLET_PARSING_ERROR));
}

TEST_F(GaslessSwapUnitTest, SubmitsNothingIfOrderIsRejected) {
  CreateWallet();
  ExpectNothingIsSent();

  auto route = MakeRoute();
  GetOrder(*route).recipient = kOther;
  auto [tx_hash, error, error_string] = Submit(std::move(route));
  EXPECT_EQ(tx_hash, "");
  EXPECT_NE(error_string, "");
}

TEST_F(GaslessSwapUnitTest, SubmitsNothingIfLocked) {
  CreateWallet();
  keyring_service_->Lock();
  ExpectNothingIsSent();

  auto [tx_hash, error, error_string] = Submit(MakeRoute());
  EXPECT_EQ(tx_hash, "");
  EXPECT_NE(error_string, "");
}

TEST_F(GaslessSwapUnitTest, SubmitsNothingIfDisabled) {
  base::test::ScopedFeatureList feature_list;
  feature_list.InitAndDisableFeature(features::kBraveWalletGaslessSwapFeature);
  CreateWallet();
  ExpectNothingIsSent();

  auto [tx_hash, error, error_string] = Submit(MakeRoute());
  EXPECT_EQ(tx_hash, "");
  EXPECT_NE(error_string, "");
}

}  // namespace brave_wallet
