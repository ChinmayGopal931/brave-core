/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/eip7702_transaction.h"

#include <array>
#include <optional>
#include <string>
#include <vector>

#include "base/functional/bind.h"
#include "base/strings/string_number_conversions.h"
#include "brave/components/brave_wallet/browser/ethereum_keyring.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "testing/gtest/include/gtest/gtest.h"

namespace brave_wallet {

namespace {

constexpr char kPrivateKey[] =
    "4646464646464646464646464646464646464646464646464646464646464646";
constexpr char kAddress[] = "0x9d8A62f656a8d1615C1294fd71e9CFb3E4855A4F";

std::optional<Eip7702Transaction> MakeRemoveDelegationTransaction(
    const std::string& nonce) {
  auto tx = Eip1559Transaction::FromTxData(mojom::TxData1559::New(
      mojom::TxData::New("0x1", nonce, "0x0", "0x186a0", kAddress, "0x0",
                         std::vector<uint8_t>()),
      "0x77359400", "0x9502f9000"));
  if (!tx) {
    return std::nullopt;
  }
  return Eip7702Transaction(*tx);
}

}  // namespace

// Generated with `cast wallet sign-auth` and `cast mktx --auth` of Foundry.
TEST(Eip7702TransactionUnitTest, GetSignedTransaction) {
  const struct {
    const char* nonce;
    const char* signed_tx;
  } cases[] = {
      {"0x0",
       "0x04f8ca018084773594008509502f9000830186a0949d8a62f656a8d1615c"
       "1294fd71e9cfb3e4855a4f8080c0f85cf85a019400000000000000000000000000"
       "000000000000000101a07aae73df281f0020a0ea1de86218c4fd12db6abe00d5fc"
       "873766dc1894b15e26a01088519801c7a2377fd155040ee77319aced99ee8ce20c"
       "95e8c97bc0680431f180a0a93363e86c4a07e59e250423811d5d8dc15f40eebcc7"
       "ff380eadceaf46f6816ba024f6d7ee92198c2aa3845ba70312c9c9eb64d1fb12c4"
       "d45e35be870abbb7f014"},
      {"0x9",
       "0x04f8ca010984773594008509502f9000830186a0949d8a62f656a8d1615c"
       "1294fd71e9cfb3e4855a4f8080c0f85cf85a019400000000000000000000000000"
       "000000000000000a01a0dc333e9f6069592079a30657ac984bd9aaa99df6ccc744"
       "5e5cd4af3188909929a011f2e2c6bce32ad9a8ba861df19c6fe1b1ebf76ed195c4"
       "0c375cea59d2e4f0e101a0a7698060b77119ccaa49465834f43e473dbc98339275"
       "aad0c07d02f08167c539a009a8c3fe9ac9decf992df3059d234725000e0f50db64"
       "10cf6709bd0f62489c72"},
      // The s of the authorization starts with a zero byte.
      {"0x40",
       "0x04f8c9014084773594008509502f9000830186a0949d8a62f656a8d1615c"
       "1294fd71e9cfb3e4855a4f8080c0f85bf859019400000000000000000000000000"
       "000000000000004101a03abdcd2e604106eea6b944812ccf1a98f0b83f5dec5d7e"
       "95461ef5c00d10d9299f7f9dfb5c7bc8f233cfc5e4f9b7beaa1895239801e67f45"
       "b05d4306362b815301a01af387e17323b985558cc9756916cd0152fd74ae2d76d4"
       "03a08d623ff0ef7792a074f3965f137bff3d4d3d2f774713bfeaab8aa231ce63fb"
       "ffcf5ada20753afc8a"},
  };

  EthereumKeyring keyring(
      {}, base::BindRepeating([](const std::string&) { return true; }));
  std::array<uint8_t, 32> private_key;
  ASSERT_TRUE(base::HexStringToSpan(kPrivateKey, private_key));
  ASSERT_EQ(keyring.ImportAccount(private_key), kAddress);

  for (const auto& entry : cases) {
    SCOPED_TRACE(entry.nonce);
    auto tx = MakeRemoveDelegationTransaction(entry.nonce);
    ASSERT_TRUE(tx);
    EXPECT_EQ(tx->type(), EthTransactionType::kEip7702);

    keyring.SignTransaction(kAddress, &*tx);
    EXPECT_EQ(tx->GetSignedTransaction(), entry.signed_tx);

    auto tx_from_value = Eip7702Transaction::FromValue(tx->ToValue());
    ASSERT_TRUE(tx_from_value);
    EXPECT_EQ(*tx_from_value, *tx);
    EXPECT_EQ(tx_from_value->GetSignedTransaction(), entry.signed_tx);
  }
}

TEST(Eip7702TransactionUnitTest, FromValue) {
  auto tx = MakeRemoveDelegationTransaction("0x0");
  ASSERT_TRUE(tx);
  const auto value = tx->ToValue();
  EXPECT_TRUE(Eip7702Transaction::FromValue(value));

  for (const auto* key : {"max_fee_per_gas", "authorization_y_parity",
                          "authorization_r", "authorization_s"}) {
    SCOPED_TRACE(key);
    auto changed_value = value.Clone();
    changed_value.Remove(key);
    EXPECT_FALSE(Eip7702Transaction::FromValue(changed_value));

    changed_value.Set(key, "?");
    EXPECT_FALSE(Eip7702Transaction::FromValue(changed_value));
  }
}

}  // namespace brave_wallet
