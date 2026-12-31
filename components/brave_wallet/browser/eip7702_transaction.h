/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_EIP7702_TRANSACTION_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_EIP7702_TRANSACTION_H_

#include <cstdint>
#include <optional>
#include <vector>

#include "base/values.h"
#include "brave/components/brave_wallet/browser/eip1559_transaction.h"
#include "brave/components/brave_wallet/common/brave_wallet_types.h"
#include "brave/components/brave_wallet/common/hash_utils.h"

namespace brave_wallet {

// Removes the delegation of the sender's account to a smart contract. The
// authorization is always for the zero address, so this can't be used to
// delegate an account.
// https://eips.ethereum.org/EIPS/eip-7702
class Eip7702Transaction : public Eip1559Transaction {
 public:
  explicit Eip7702Transaction(const Eip1559Transaction& tx);
  Eip7702Transaction(const Eip7702Transaction&);
  ~Eip7702Transaction() override;
  bool operator==(const Eip7702Transaction&) const = default;

  static std::optional<Eip7702Transaction> FromValue(
      const base::DictValue& value);

  // keccak(0x05 || rlp([chain_id, address, nonce]))
  KeccakHashArray GetHashedAuthorizationToSign() const;
  // Has to be done before the transaction itself is signed.
  void ProcessAuthorizationSignature(const Secp256k1Signature& signature);

 protected:
  // 0x04 || rlp([chain_id, nonce, max_priority_fee_per_gas, max_fee_per_gas,
  // gas_limit, destination, value, data, access_list, authorization_list])
  std::vector<uint8_t> GetMessageToSignImpl() const override;

  // 0x04 || rlp([chain_id, nonce, max_priority_fee_per_gas, max_fee_per_gas,
  // gas_limit, destination, value, data, access_list, authorization_list,
  // signature_y_parity, signature_r, signature_s])
  std::vector<uint8_t> Serialize() const override;

  base::DictValue ToValueImpl() const override;

 private:
  base::ListValue GetAuthorizationFields() const;
  base::ListValue GetTransactionFields() const;

  uint256_t authorization_y_parity_ = 0;
  std::vector<uint8_t> authorization_r_;
  std::vector<uint8_t> authorization_s_;
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_EIP7702_TRANSACTION_H_
