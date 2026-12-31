/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/eip7702_transaction.h"

#include <utility>

#include "base/base64.h"
#include "base/check.h"
#include "base/containers/extend.h"
#include "base/containers/to_vector.h"
#include "brave/components/brave_wallet/browser/rlp_encode.h"
#include "brave/components/brave_wallet/common/eth_address.h"
#include "brave/components/brave_wallet/common/hex_utils.h"

namespace brave_wallet {

namespace {

constexpr uint8_t kAuthorizationMagic = 0x05;

constexpr char kAuthorizationYParity[] = "authorization_y_parity";
constexpr char kAuthorizationR[] = "authorization_r";
constexpr char kAuthorizationS[] = "authorization_s";

}  // namespace

Eip7702Transaction::Eip7702Transaction(const Eip1559Transaction& tx)
    : Eip1559Transaction(tx) {
  type_ = EthTransactionType::kEip7702;
}

Eip7702Transaction::Eip7702Transaction(const Eip7702Transaction&) = default;
Eip7702Transaction::~Eip7702Transaction() = default;

// static
std::optional<Eip7702Transaction> Eip7702Transaction::FromValue(
    const base::DictValue& value) {
  const auto tx_1559 = Eip1559Transaction::FromValue(value);
  const auto y_parity = value.FindStr(kAuthorizationYParity);
  const auto r = value.FindStr(kAuthorizationR);
  const auto s = value.FindStr(kAuthorizationS);
  if (!tx_1559 || !y_parity || !r || !s) {
    return std::nullopt;
  }

  const auto y_parity_number = HexValueToUint256(*y_parity);
  auto r_bytes = base::Base64Decode(*r);
  auto s_bytes = base::Base64Decode(*s);
  if (!y_parity_number || !r_bytes || !s_bytes) {
    return std::nullopt;
  }

  Eip7702Transaction tx(*tx_1559);
  tx.authorization_y_parity_ = *y_parity_number;
  tx.authorization_r_ = std::move(*r_bytes);
  tx.authorization_s_ = std::move(*s_bytes);
  return tx;
}

KeccakHashArray Eip7702Transaction::GetHashedAuthorizationToSign() const {
  std::vector<uint8_t> message = {kAuthorizationMagic};
  base::Extend(message, RLPEncode(GetAuthorizationFields()));
  return KeccakHash(message);
}

void Eip7702Transaction::ProcessAuthorizationSignature(
    const Secp256k1Signature& signature) {
  authorization_y_parity_ = signature.recid();
  authorization_r_ = base::ToVector(signature.rs_bytes().first(32u));
  authorization_s_ = base::ToVector(signature.rs_bytes().subspan(32u, 32u));
}

std::vector<uint8_t> Eip7702Transaction::GetMessageToSignImpl() const {
  std::vector<uint8_t> result = {static_cast<uint8_t>(type_)};
  base::Extend(result, RLPEncode(GetTransactionFields()));
  return result;
}

std::vector<uint8_t> Eip7702Transaction::Serialize() const {
  auto fields = GetTransactionFields();
  fields.Append(RLPUint256ToBlob(v_));
  fields.Append(RLPUint256ToBlob(r_));
  fields.Append(RLPUint256ToBlob(s_));

  std::vector<uint8_t> result = {static_cast<uint8_t>(type_)};
  base::Extend(result, RLPEncode(fields));
  return result;
}

base::DictValue Eip7702Transaction::ToValueImpl() const {
  auto tx = Eip1559Transaction::ToValueImpl();
  tx.Set(kAuthorizationYParity, Uint256ValueToHex(authorization_y_parity_));
  tx.Set(kAuthorizationR, base::Base64Encode(authorization_r_));
  tx.Set(kAuthorizationS, base::Base64Encode(authorization_s_));
  return tx;
}

base::ListValue Eip7702Transaction::GetAuthorizationFields() const {
  CHECK(nonce_);
  base::ListValue fields;
  fields.Append(RLPUint256ToBlob(chain_id_));
  fields.Append(base::Value(EthAddress::ZeroAddress().bytes()));
  // The nonce of the sender was already increased by this transaction when the
  // authorization is checked.
  fields.Append(RLPUint256ToBlob(*nonce_ + 1));
  return fields;
}

base::ListValue Eip7702Transaction::GetTransactionFields() const {
  CHECK(chain_id_);
  CHECK(nonce_);

  auto authorization = GetAuthorizationFields();
  authorization.Append(RLPUint256ToBlob(authorization_y_parity_));
  authorization.Append(RLPUint256ToBlob(authorization_r_));
  authorization.Append(RLPUint256ToBlob(authorization_s_));
  base::ListValue authorization_list;
  authorization_list.Append(std::move(authorization));

  base::ListValue fields;
  fields.Append(RLPUint256ToBlob(chain_id_));
  fields.Append(RLPUint256ToBlob(*nonce_));
  fields.Append(RLPUint256ToBlob(max_priority_fee_per_gas_));
  fields.Append(RLPUint256ToBlob(max_fee_per_gas_));
  fields.Append(RLPUint256ToBlob(gas_limit_));
  fields.Append(base::Value::BlobStorage(GetToBytes()));
  fields.Append(RLPUint256ToBlob(value_));
  fields.Append(base::Value(data_));
  fields.Append(base::Value(AccessListToValue(access_list_)));
  fields.Append(std::move(authorization_list));
  return fields;
}

}  // namespace brave_wallet
