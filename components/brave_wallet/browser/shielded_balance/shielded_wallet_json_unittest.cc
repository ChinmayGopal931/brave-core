/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet_json.h"

#include <cstdint>
#include <optional>
#include <string_view>
#include <utility>
#include <vector>

#include "base/test/values_test_util.h"
#include "base/values.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "testing/gmock/include/gmock/gmock.h"
#include "testing/gtest/include/gtest/gtest.h"
#include "url/gurl.h"

namespace brave_wallet {

using base::test::ParseJsonDict;
using testing::ElementsAre;
using testing::IsEmpty;
using testing::Pair;

namespace {

constexpr std::string_view kNodeRequest = R"({
  "method": "POST",
  "url": "node",
  "chainId": "0xaa36a7",
  "headers": {"Content-Type": "application/json"},
  "body": "{}"
})";

constexpr std::string_view kBalance = R"({
  "chainId": "0xaa36a7",
  "ready": "99500000",
  "waiting": "49750000",
  "notes": [
    {"value": "99500000", "approved": true, "block": 1,
     "deposit": 0, "depositor": "0x01"},
    {"value": "49750000", "approved": false, "block": 2,
     "deposit": 1, "depositor": "0x02"}
  ],
  "block": 9,
  "listsMatchChain": true,
  "minimumDeposit": "25000000",
  "depositFeeBps": 50
})";

constexpr std::string_view kDeposit = R"({
  "transactions": [
    {"to": "0x01", "data": "0x0a0b", "value": "0x0"},
    {"to": "0x02", "data": "0x", "value": "0x0"}
  ],
  "private": "99500000"
})";

constexpr std::string_view kPayment = R"({
  "receives": "39960000",
  "fee": "40000",
  "request": {
    "method": "POST",
    "url": "https://relayer.example/request",
    "headers": {},
    "body": "{}"
  },
  "transaction": {}
})";

// Expects that `parse` fails if one of `keys` is missing in `json` or has the
// wrong type.
template <typename Parse>
void ExpectAllRequired(std::string_view json,
                       const std::vector<std::string_view>& keys,
                       Parse parse) {
  for (const auto key : keys) {
    SCOPED_TRACE(key);
    auto dict = ParseJsonDict(json);
    ASSERT_TRUE(dict.Remove(key));
    EXPECT_FALSE(parse(dict));
    dict.Set(key, base::Value());
    EXPECT_FALSE(parse(dict));
    dict.Set(key, true);
    EXPECT_FALSE(parse(dict));
  }
}

}  // namespace

TEST(ShieldedWalletJsonUnitTest, ToShieldedAnswersJson) {
  EXPECT_EQ(ToShieldedAnswersJson({}), "[]");
  // Numbers keep all their digits.
  EXPECT_EQ(ToShieldedAnswersJson({R"({"result": 12345678901234567890})",
                                   std::nullopt, "[1, 2]"}),
            R"([{"result": 12345678901234567890},null,[1, 2]])");
}

TEST(ShieldedWalletJsonUnitTest, ToShieldedAnswersJsonDropsInvalidAnswers) {
  for (const char* answer : {"", "<html></html>", "1,2", "1],[2", "{",
                             "\xEF\xBB\xBF{}", "{} // comment"}) {
    SCOPED_TRACE(answer);
    EXPECT_EQ(ToShieldedAnswersJson({answer, "{}"}), "[null,{}]");
  }
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldedRequest) {
  auto request = ParseShieldedRequest(ParseJsonDict(kNodeRequest));
  ASSERT_TRUE(request);
  EXPECT_EQ(request->method, "POST");
  EXPECT_FALSE(request->url);
  EXPECT_EQ(request->chain_id, mojom::kSepoliaChainId);
  EXPECT_THAT(request->headers,
              ElementsAre(Pair("Content-Type", "application/json")));
  EXPECT_EQ(request->body, "{}");

  request = ParseShieldedRequest(ParseJsonDict(
      R"({"method": "GET", "url": "https://lists.example/", "headers": {}})"));
  ASSERT_TRUE(request);
  EXPECT_EQ(request->method, "GET");
  EXPECT_EQ(request->url, GURL("https://lists.example/"));
  EXPECT_THAT(request->headers, IsEmpty());
  EXPECT_FALSE(request->body);
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldedRequestRefusesInvalidRequest) {
  ExpectAllRequired(kNodeRequest, {"method", "url", "headers"},
                    &ParseShieldedRequest);

  for (const auto& [key, value] :
       {std::pair("method", "DELETE"), std::pair("url", ""),
        std::pair("url", "node.example")}) {
    SCOPED_TRACE(value);
    auto dict = ParseJsonDict(kNodeRequest);
    dict.Set(key, value);
    EXPECT_FALSE(ParseShieldedRequest(dict));
  }

  for (const char* headers :
       {R"({"Name": 1})", R"({"Na me": "value"})", R"({"Name": "a\r\nb"})"}) {
    SCOPED_TRACE(headers);
    auto dict = ParseJsonDict(kNodeRequest);
    dict.Set("headers", ParseJsonDict(headers));
    EXPECT_FALSE(ParseShieldedRequest(dict));
  }
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldedSyncRequests) {
  base::ListValue list;
  list.Append(ParseJsonDict(kNodeRequest));
  list.Append(ParseJsonDict(kNodeRequest));
  auto dict = base::DictValue().Set("requests", std::move(list));
  auto requests = ParseShieldedSyncRequests(dict);
  ASSERT_TRUE(requests);
  EXPECT_EQ(requests->size(), 2u);

  // One invalid request makes the answers useless.
  dict.FindList("requests")
      ->Append(ParseJsonDict(kNodeRequest).Set("url", "node.example"));
  EXPECT_FALSE(ParseShieldedSyncRequests(dict));

  // A complete sync needs no requests.
  requests = ParseShieldedSyncRequests(ParseJsonDict(R"({"requests": []})"));
  ASSERT_TRUE(requests);
  EXPECT_THAT(*requests, IsEmpty());
  EXPECT_FALSE(ParseShieldedSyncRequests({}));
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldedBalance) {
  const auto balance = ParseShieldedBalance(ParseJsonDict(kBalance));
  ASSERT_TRUE(balance);
  EXPECT_EQ(balance->chain_id, mojom::kSepoliaChainId);
  ASSERT_TRUE(balance->totals);
  EXPECT_EQ(balance->totals->ready, "99500000");
  EXPECT_EQ(balance->totals->waiting, "49750000");
  ASSERT_EQ(balance->notes.size(), 2u);
  EXPECT_EQ(balance->notes[0],
            mojom::ShieldedNote::New("99500000", true, 0, "0x01"));
  EXPECT_EQ(balance->notes[1],
            mojom::ShieldedNote::New("49750000", false, 1, "0x02"));
  EXPECT_EQ(balance->minimum_deposit, "25000000");
  EXPECT_EQ(balance->deposit_fee_bps, 50u);
}

TEST(ShieldedWalletJsonUnitTest, OlderLibraryUsesEthereum) {
  auto dict = ParseJsonDict(kNodeRequest);
  ASSERT_TRUE(dict.Remove("chainId"));
  const auto request = ParseShieldedRequest(dict);
  ASSERT_TRUE(request);
  EXPECT_EQ(request->chain_id, mojom::kMainnetChainId);

  dict = ParseJsonDict(kBalance);
  ASSERT_TRUE(dict.Remove("chainId"));
  const auto balance = ParseShieldedBalance(dict);
  ASSERT_TRUE(balance);
  EXPECT_EQ(balance->chain_id, mojom::kMainnetChainId);
}

TEST(ShieldedWalletJsonUnitTest, RecoveryRequiresOnlyVerifiedDeposits) {
  auto dict = ParseJsonDict(kBalance);
  dict.Set("depositsMatchChain", true);
  dict.Set("listsMatchChain", false);
  auto balance = ParseShieldedBalance(dict);
  ASSERT_TRUE(balance);
  EXPECT_FALSE(balance->totals);
  ASSERT_EQ(balance->notes.size(), 2u);
  EXPECT_EQ(balance->notes[0],
            mojom::ShieldedNote::New("99500000", false, 0, "0x01"));
  EXPECT_EQ(balance->notes[1],
            mojom::ShieldedNote::New("49750000", false, 1, "0x02"));

  dict.Set("depositsMatchChain", false);
  EXPECT_FALSE(ParseShieldedBalance(dict));
  dict.Set("listsMatchChain", true);
  EXPECT_FALSE(ParseShieldedBalance(dict));
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldedBalanceRefusesInvalidBalance) {
  ExpectAllRequired(
      kBalance,
      {"ready", "waiting", "notes", "minimumDeposit", "depositFeeBps"},
      &ParseShieldedBalance);

  auto dict = ParseJsonDict(kBalance);
  ASSERT_TRUE(dict.Remove("listsMatchChain"));
  EXPECT_FALSE(ParseShieldedBalance(dict));

  dict = ParseJsonDict(kBalance);
  dict.Set("listsMatchChain", false);
  EXPECT_FALSE(ParseShieldedBalance(dict));

  dict = ParseJsonDict(kBalance);
  dict.Set("depositFeeBps", -1);
  EXPECT_FALSE(ParseShieldedBalance(dict));

  dict = ParseJsonDict(kBalance);
  dict.FindList("notes")->Append(base::DictValue().Set("value", "1"));
  EXPECT_FALSE(ParseShieldedBalance(dict));

  dict = ParseJsonDict(kBalance);
  dict.FindList("notes")->front().GetDict().Set("deposit", -1);
  EXPECT_FALSE(ParseShieldedBalance(dict));
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldedDeposit) {
  const auto transactions = ParseShieldedDeposit(ParseJsonDict(kDeposit));
  ASSERT_EQ(transactions.size(), 2u);
  EXPECT_EQ(transactions[0], mojom::ShieldTransaction::New(
                                 "0x01", std::vector<uint8_t>{0x0a, 0x0b}));
  EXPECT_EQ(transactions[1],
            mojom::ShieldTransaction::New("0x02", std::vector<uint8_t>()));
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldedDepositRefusesInvalidDeposit) {
  EXPECT_THAT(ParseShieldedDeposit({}), IsEmpty());

  // One of the two transactions alone would be wrong.
  for (const char* transaction :
       {R"({"to": "0x03"})", R"({"data": "0x"})",
        R"({"to": "0x03", "data": "0xzz"})", R"({"to": 3, "data": "0x"})"}) {
    SCOPED_TRACE(transaction);
    auto dict = ParseJsonDict(kDeposit);
    dict.FindList("transactions")->Append(ParseJsonDict(transaction));
    EXPECT_THAT(ParseShieldedDeposit(dict), IsEmpty());
  }
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldTransaction) {
  EXPECT_EQ(ParseShieldTransaction(ParseJsonDict(
                R"({"to": "0x01", "data": "0x0a", "value": "0x0"})")),
            mojom::ShieldTransaction::New("0x01", std::vector<uint8_t>{0x0a}));
  EXPECT_FALSE(ParseShieldTransaction({}));
  EXPECT_FALSE(
      ParseShieldTransaction(ParseJsonDict(R"({"to": "0x01", "data": "zz"})")));
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldedPayment) {
  const auto prepared = ParseShieldedPayment(ParseJsonDict(kPayment));
  ASSERT_TRUE(prepared);
  EXPECT_EQ(prepared->payment,
            mojom::ShieldedPayment::New("39960000", "40000"));
  EXPECT_EQ(prepared->request.url, GURL("https://relayer.example/request"));
}

TEST(ShieldedWalletJsonUnitTest, ParseShieldedPaymentRefusesInvalidPayment) {
  ExpectAllRequired(kPayment, {"receives", "fee", "request"},
                    &ParseShieldedPayment);

  auto dict = ParseJsonDict(kPayment);
  dict.FindDict("request")->Set("url", "");
  EXPECT_FALSE(ParseShieldedPayment(dict));
}

}  // namespace brave_wallet
