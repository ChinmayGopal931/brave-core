/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/gasless_swap.h"

#include <cstdint>
#include <limits>
#include <optional>
#include <string>
#include <string_view>

#include "base/containers/span.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/string_split.h"
#include "base/strings/string_util.h"
#include "base/time/time.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/brave_wallet_types.h"
#include "brave/components/brave_wallet/common/eth_abi_utils.h"
#include "brave/components/brave_wallet/common/eth_address.h"
#include "brave/components/brave_wallet/common/eth_sign_typed_data_helper.h"
#include "brave/components/brave_wallet/common/hex_utils.h"
#include "brave/components/brave_wallet/common/string_utils.h"

namespace brave_wallet {

namespace {

// The CREATE2 address of extras/gasless-swap/contracts/src/GaslessSwap.sol, so
// only that code can be there.
constexpr char kGaslessSwapContractAddress[] =
    "0xCF7bf5cEeE1088a15b2aCFEF8ED3EdDDD20819f3";
constexpr char kUsdcContractAddress[] =
    "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
constexpr char kUsdcSymbol[] = "USDC";
constexpr int kUsdcDecimals = 6;
constexpr uint256_t kMainnetChainIdNumber = 1;
constexpr uint256_t kHundredPercentInBps = 10'000;

// Of the sold amount.
constexpr uint256_t kMaxSwapFeePercentage = 1;

constexpr base::TimeDelta kMaxOrderLifetime = base::Minutes(30);

KeccakHashArray HashString(std::string_view value) {
  return KeccakHash(base::as_byte_span(value));
}

// An empty address stands for ETH, which is the zero address in the contract.
std::optional<EthAddress> ParseToken(const std::string& address) {
  return address.empty() ? EthAddress::ZeroAddress()
                         : EthAddress::From0xHex(address);
}

// Round up only a nonzero fraction of a basis point. Converting through
// double would turn 0.55% into slightly more than 55 basis points.
std::optional<uint32_t> ParseSlippageBps(std::string_view percentage) {
  const auto parts = base::SplitStringOnce(percentage, '.');
  const auto whole = parts ? parts->first : percentage;
  const auto fraction = parts ? parts->second : std::string_view();
  constexpr std::string_view kDigits = "0123456789";
  uint32_t percent = 0;
  if ((whole.empty() && fraction.empty()) ||
      !base::ContainsOnlyChars(whole, kDigits) ||
      !base::ContainsOnlyChars(fraction, kDigits) ||
      (!whole.empty() && !base::StringToUint(whole, &percent)) ||
      percent > 100) {
    return std::nullopt;
  }

  uint32_t bps = percent * 100;
  if (!fraction.empty()) {
    bps += (fraction[0] - '0') * 10;
  }
  if (fraction.size() >= 2) {
    bps += fraction[1] - '0';
  }
  if (fraction.find_first_not_of('0', 2) != std::string_view::npos) {
    ++bps;
  }
  if (bps > kHundredPercentInBps) {
    return std::nullopt;
  }
  return bps;
}

// Returns the least amount that the user accepts after having seen
// `route.destination_amount`.
std::optional<uint256_t> GetLeastAcceptableAmount(
    const mojom::SwapQuoteParams& params,
    const mojom::Gate3SwapRoute& route) {
  const auto amount = Base10ValueToUint256(route.destination_amount);
  const auto slippage_bps = ParseSlippageBps(params.slippage_percentage);
  if (!amount || !slippage_bps ||
      *amount > std::numeric_limits<uint256_t>::max() / kHundredPercentInBps) {
    return std::nullopt;
  }
  return *amount * (kHundredPercentInBps - *slippage_bps) /
         kHundredPercentInBps;
}

KeccakHashArray GetUsdcDomainHash() {
  return KeccakHash(
      eth_abi::TupleEncoder()
          .AddFixedBytes(
              HashString("EIP712Domain(string name,string version,uint256 "
                         "chainId,address verifyingContract)"))
          .AddFixedBytes(HashString("USD Coin"))
          .AddFixedBytes(HashString("2"))
          .AddUint256(kMainnetChainIdNumber)
          .AddAddress(*EthAddress::From0xHex(kUsdcContractAddress))
          .Encode());
}

}  // namespace

std::optional<KeccakHashArray> GetGaslessSwapHashToSign(
    const mojom::SwapQuoteParams& params,
    const mojom::Gate3SwapRoute& route) {
  if (!route.transaction_params ||
      !route.transaction_params->is_gasless_transaction_params() ||
      !route.network_fee) {
    return std::nullopt;
  }
  const auto& order =
      *route.transaction_params->get_gasless_transaction_params();

  if (order.chain->coin != mojom::CoinType::ETH ||
      order.chain->chain_id != mojom::kMainnetChainId ||
      params.from_chain_id != mojom::kMainnetChainId ||
      params.to_chain_id != mojom::kMainnetChainId) {
    return std::nullopt;
  }

  const auto contract = *EthAddress::From0xHex(kGaslessSwapContractAddress);
  const auto usdc = *EthAddress::From0xHex(kUsdcContractAddress);
  const auto user = EthAddress::From0xHex(params.from_account_id->address);
  const auto recipient = EthAddress::From0xHex(params.to_account_id->address);
  const auto buy_token = ParseToken(params.to_token);
  if (!user || !recipient || !buy_token ||
      EthAddress::From0xHex(order.contract) != contract ||
      EthAddress::From0xHex(order.sell_token) != usdc ||
      EthAddress::From0xHex(params.from_token) != usdc ||
      EthAddress::From0xHex(order.user) != user ||
      EthAddress::From0xHex(order.recipient) != recipient ||
      ParseToken(order.buy_token) != buy_token) {
    return std::nullopt;
  }

  if (order.sell_amount != params.from_amount ||
      order.sell_amount != route.source_amount ||
      order.min_buy_amount != route.destination_amount_min ||
      order.network_fee != route.network_fee->amount ||
      route.network_fee->decimals != kUsdcDecimals ||
      route.network_fee->symbol != kUsdcSymbol) {
    return std::nullopt;
  }
  const auto sell_amount = Base10ValueToUint256(order.sell_amount);
  const auto min_buy_amount = Base10ValueToUint256(order.min_buy_amount);
  const auto least_acceptable_amount = GetLeastAcceptableAmount(params, route);
  const auto network_fee = Base10ValueToUint256(order.network_fee);
  const auto swap_fee = Base10ValueToUint256(order.swap_fee);
  const auto deadline = Base10ValueToUint256(order.deadline);
  if (!sell_amount || !min_buy_amount || !least_acceptable_amount ||
      !network_fee || !swap_fee || !deadline || *min_buy_amount == 0 ||
      *min_buy_amount < *least_acceptable_amount ||
      *swap_fee > *sell_amount * kMaxSwapFeePercentage / 100 ||
      *network_fee >= *sell_amount - *swap_fee) {
    return std::nullopt;
  }

  const auto now = base::Time::Now();
  if (*deadline <= static_cast<uint256_t>(now.ToTimeT()) ||
      *deadline > static_cast<uint256_t>((now + kMaxOrderLifetime).ToTimeT())) {
    return std::nullopt;
  }

  const auto salt = PrefixedHexStringToBytes(order.salt);
  if (!salt || salt->size() != eth_abi::kRowLength) {
    return std::nullopt;
  }

  const auto order_hash = KeccakHash(eth_abi::TupleEncoder()
                                         .AddAddress(*user)
                                         .AddUint256(*sell_amount)
                                         .AddAddress(*buy_token)
                                         .AddUint256(*min_buy_amount)
                                         .AddAddress(*recipient)
                                         .AddUint256(*network_fee)
                                         .AddUint256(*swap_fee)
                                         .AddUint256(*deadline)
                                         .AddFixedBytes(*salt)
                                         .Encode());

  // https://eips.ethereum.org/EIPS/eip-3009
  const auto authorization_hash = KeccakHash(
      eth_abi::TupleEncoder()
          .AddFixedBytes(HashString(
              "ReceiveWithAuthorization(address from,address to,uint256 "
              "value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"))
          .AddAddress(*user)
          .AddAddress(contract)
          .AddUint256(*sell_amount)
          .AddUint256(0)
          .AddUint256(*deadline)
          .AddFixedBytes(order_hash)
          .Encode());

  return EthSignTypedDataHelper::GetTypedDataMessageToSign(GetUsdcDomainHash(),
                                                           authorization_hash);
}

}  // namespace brave_wallet
