/* Copyright (c) 2022 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/solana_instruction_builder.h"

#include <optional>
#include <string>
#include <vector>

#include "brave/components/brave_wallet/browser/solana_account_meta.h"
#include "brave/components/brave_wallet/browser/solana_instruction.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/hex_utils.h"
#include "testing/gtest/include/gtest/gtest.h"

namespace brave_wallet::solana {

namespace {

constexpr char kOwner[] = "BrG44HdsEhzapvs8bEqzvkq4egwevS3fRE6ze2ENo6S8";
constexpr char kStakeAccount[] = "G63UkAjDKdt9bkerd4ensbfmBzAa8iUZZm7KPwnjquny";
constexpr char kVoteAccount[] = "JDqrvDz8d8tFCADashbUKQDKfJZFobNy13ugN65t1wvV";

SolanaAccountMeta Signer(const std::string& pubkey) {
  return SolanaAccountMeta(pubkey, std::nullopt, true, false);
}

SolanaAccountMeta Writable(const std::string& pubkey) {
  return SolanaAccountMeta(pubkey, std::nullopt, false, true);
}

SolanaAccountMeta ReadOnly(const std::string& pubkey) {
  return SolanaAccountMeta(pubkey, std::nullopt, false, false);
}

}  // namespace

namespace system_program {

TEST(SolanaInstructionBuilderUnitTest, TransferSOL) {
  auto ins = Transfer("pubkey1", "pubkey2", 10000000);
  ASSERT_TRUE(ins);
  EXPECT_EQ(
      ins.value(),
      SolanaInstruction(
          mojom::kSolanaSystemProgramId,
          {SolanaAccountMeta("pubkey1", std::nullopt, true, true),
           SolanaAccountMeta("pubkey2", std::nullopt, false, true)},
          std::vector<uint8_t>({2, 0, 0, 0, 128, 150, 152, 0, 0, 0, 0, 0})));

  ins = Transfer("", "", 10000000);
  EXPECT_FALSE(ins);
}

TEST(SolanaInstructionBuilderUnitTest, CreateAccountWithSeed) {
  // Same data as from StakeProgram.createAccountWithSeed of @solana/web3.js.
  const auto data = PrefixedHexStringToBytes(
      "0x03000000a133595b73d2d9d44c9fabc828969d46c547182cd16c8f043afbd73ec9ac9f"
      "c507000000000000007374616b653a30809fbd3b00000000c80000000000000006a1d817"
      "9137542a983437bdfe2a7ab2557f535c8a78722b68a49dc000000000");
  ASSERT_TRUE(data);
  EXPECT_EQ(
      CreateAccountWithSeed(kOwner, kStakeAccount, "stake:0", 1002282880,
                            stake_program::kStakeAccountSize,
                            mojom::kSolanaStakeProgramId),
      SolanaInstruction(mojom::kSolanaSystemProgramId,
                        {SolanaAccountMeta(kOwner, std::nullopt, true, true),
                         Writable(kStakeAccount)},
                        *data));

  EXPECT_FALSE(CreateAccountWithSeed("owner", kStakeAccount, "stake:0", 1, 200,
                                     mojom::kSolanaStakeProgramId));
  EXPECT_FALSE(CreateAccountWithSeed(kOwner, "", "stake:0", 1, 200,
                                     mojom::kSolanaStakeProgramId));
  EXPECT_FALSE(
      CreateAccountWithSeed(kOwner, kStakeAccount, "stake:0", 1, 200, ""));
}

}  // namespace system_program

namespace stake_program {

// The expected values are the same as from StakeProgram of @solana/web3.js.
TEST(SolanaInstructionBuilderUnitTest, InitializeStake) {
  const auto data = PrefixedHexStringToBytes(
      "0x00000000a133595b73d2d9d44c9fabc828969d46c547182cd16c8f043afbd73ec9ac9f"
      "c5a133595b73d2d9d44c9fabc828969d46c547182cd16c8f043afbd73ec9ac9fc5000000"
      "000000000000000000000000000000000000000000000000000000000000000000000000"
      "000000000000000000");
  ASSERT_TRUE(data);
  EXPECT_EQ(Initialize(kStakeAccount, kOwner),
            SolanaInstruction(mojom::kSolanaStakeProgramId,
                              {Writable(kStakeAccount),
                               ReadOnly(mojom::kSolanaSysvarRentProgramId)},
                              *data));

  EXPECT_FALSE(Initialize("", kOwner));
  EXPECT_FALSE(Initialize(kStakeAccount, "owner"));
}

TEST(SolanaInstructionBuilderUnitTest, DelegateStake) {
  EXPECT_EQ(
      DelegateStake(kStakeAccount, kVoteAccount, kOwner),
      SolanaInstruction(mojom::kSolanaStakeProgramId,
                        {Writable(kStakeAccount), ReadOnly(kVoteAccount),
                         ReadOnly(mojom::kSolanaSysvarClockProgramId),
                         ReadOnly(mojom::kSolanaSysvarStakeHistoryProgramId),
                         ReadOnly(mojom::kSolanaStakeConfigId), Signer(kOwner)},
                        std::vector<uint8_t>({2, 0, 0, 0})));

  EXPECT_FALSE(DelegateStake("", kVoteAccount, kOwner));
  EXPECT_FALSE(DelegateStake(kStakeAccount, "", kOwner));
  EXPECT_FALSE(DelegateStake(kStakeAccount, kVoteAccount, ""));
}

TEST(SolanaInstructionBuilderUnitTest, DeactivateStake) {
  EXPECT_EQ(Deactivate(kStakeAccount, kOwner),
            SolanaInstruction(
                mojom::kSolanaStakeProgramId,
                {Writable(kStakeAccount),
                 ReadOnly(mojom::kSolanaSysvarClockProgramId), Signer(kOwner)},
                std::vector<uint8_t>({5, 0, 0, 0})));

  EXPECT_FALSE(Deactivate("", kOwner));
  EXPECT_FALSE(Deactivate(kStakeAccount, ""));
}

TEST(SolanaInstructionBuilderUnitTest, WithdrawStake) {
  EXPECT_EQ(
      Withdraw(kStakeAccount, kOwner, 1002282880),
      SolanaInstruction(
          mojom::kSolanaStakeProgramId,
          {Writable(kStakeAccount), Writable(kOwner),
           ReadOnly(mojom::kSolanaSysvarClockProgramId),
           ReadOnly(mojom::kSolanaSysvarStakeHistoryProgramId), Signer(kOwner)},
          std::vector<uint8_t>(
              {4, 0, 0, 0, 0x80, 0x9f, 0xbd, 0x3b, 0, 0, 0, 0})));

  EXPECT_FALSE(Withdraw("", kOwner, 1));
  EXPECT_FALSE(Withdraw(kStakeAccount, "", 1));
}

}  // namespace stake_program

namespace spl_token_program {

TEST(SolanaInstructionBuilderUnitTest, TransferSPLToken) {
  auto ins =
      TransferChecked("program", "source", "mint_address", "destination",
                      "authority", std::vector<std::string>(), 10000000, 2u);
  ASSERT_TRUE(ins);
  EXPECT_EQ(ins.value(),
            SolanaInstruction(
                "program",
                {SolanaAccountMeta("source", std::nullopt, false, true),
                 SolanaAccountMeta("mint_address", std::nullopt, false, false),
                 SolanaAccountMeta("destination", std::nullopt, false, true),
                 SolanaAccountMeta("authority", std::nullopt, true, false)},
                std::vector<uint8_t>({12, 128, 150, 152, 0, 0, 0, 0, 0, 2})));

  ins = TransferChecked(
      "program", "source", "mint_address", "destination", "authority",
      std::vector<std::string>({"signer1", "signer2"}), 10000000, 2u);
  ASSERT_TRUE(ins);
  EXPECT_EQ(ins.value(),
            SolanaInstruction(
                "program",
                {SolanaAccountMeta("source", std::nullopt, false, true),
                 SolanaAccountMeta("mint_address", std::nullopt, false, false),
                 SolanaAccountMeta("destination", std::nullopt, false, true),
                 SolanaAccountMeta("authority", std::nullopt, false, false),
                 SolanaAccountMeta("signer1", std::nullopt, true, false),
                 SolanaAccountMeta("signer2", std::nullopt, true, false)},
                std::vector<uint8_t>({12, 128, 150, 152, 0, 0, 0, 0, 0, 2})));

  ins = TransferChecked("program", "source", "mint_address", "destination",
                        "authority", std::vector<std::string>(), 1, 2);
  ASSERT_TRUE(ins);
  EXPECT_EQ(ins.value(),
            SolanaInstruction(
                "program",
                {SolanaAccountMeta("source", std::nullopt, false, true),
                 SolanaAccountMeta("mint_address", std::nullopt, false, false),
                 SolanaAccountMeta("destination", std::nullopt, false, true),
                 SolanaAccountMeta("authority", std::nullopt, true, false)},
                std::vector<uint8_t>({12, 1, 0, 0, 0, 0, 0, 0, 0, 2})));

  ins = TransferChecked("", "", "", "", "", std::vector<std::string>(), 1, 2);
  EXPECT_FALSE(ins);
}

TEST(SolanaInstructionBuilderUnitTest, RevokeSPLTokenDelegate) {
  EXPECT_EQ(Revoke("program", "source", "owner"),
            SolanaInstruction("program", {Writable("source"), Signer("owner")},
                              std::vector<uint8_t>({5})));

  EXPECT_FALSE(Revoke("", "source", "owner"));
  EXPECT_FALSE(Revoke("program", "", "owner"));
  EXPECT_FALSE(Revoke("program", "source", ""));
}

}  // namespace spl_token_program

namespace spl_associated_token_account_program {

TEST(SolanaInstructionBuilderUnitTest, CreateAssociatedTokenAccount) {
  auto ins = CreateAssociatedTokenAccount(
      "program", "funding_address", "wallet_address",
      "associated_token_account_address", "spl_token_mint_address");
  ASSERT_TRUE(ins);
  EXPECT_EQ(
      ins.value(),
      SolanaInstruction(
          mojom::kSolanaAssociatedTokenProgramId,
          {SolanaAccountMeta("funding_address", std::nullopt, true, true),
           SolanaAccountMeta("associated_token_account_address", std::nullopt,
                             false, true),
           SolanaAccountMeta("wallet_address", std::nullopt, false, false),
           SolanaAccountMeta("spl_token_mint_address", std::nullopt, false,
                             false),
           SolanaAccountMeta(mojom::kSolanaSystemProgramId, std::nullopt, false,
                             false),
           SolanaAccountMeta("program", std::nullopt, false, false)},
          std::vector<uint8_t>()));

  EXPECT_FALSE(CreateAssociatedTokenAccount("", "funding_address",
                                            "associated_token_account_address",
                                            "wallet_address", ""));

  EXPECT_FALSE(CreateAssociatedTokenAccount("program", "funding_address",
                                            "associated_token_account_address",
                                            "wallet_address", ""));
  EXPECT_FALSE(CreateAssociatedTokenAccount("program", "funding_address", "",
                                            "wallet_address",
                                            "spl_token_mint_address"));
  EXPECT_FALSE(CreateAssociatedTokenAccount("program", "funding_address",
                                            "associated_token_account_address",
                                            "", "spl_token_mint_address"));
  EXPECT_FALSE(CreateAssociatedTokenAccount("program", "funding_address",
                                            "associated_token_account_address",
                                            "wallet_address", ""));
}

}  // namespace spl_associated_token_account_program

namespace compute_budget_program {

TEST(SolanaInstructionBuilderUnitTest, SetComputeUnitLimit) {
  auto instruction = SetComputeUnitLimit(1);
  std::vector<uint8_t> expected_data1 = {2, 1, 0, 0, 0};
  EXPECT_EQ(instruction,
            SolanaInstruction(mojom::kSolanaComputeBudgetProgramId, {},
                              base::span<const uint8_t>(expected_data1)));

  instruction = SetComputeUnitLimit(99);
  std::vector<uint8_t> expected_data2 = {2, 99, 0, 0, 0};
  EXPECT_EQ(instruction,
            SolanaInstruction(mojom::kSolanaComputeBudgetProgramId, {},
                              base::span<const uint8_t>(expected_data2)));
}

TEST(SolanaInstructionBuilderUnitTest, SetComputeUnitPrice) {
  auto instruction = SetComputeUnitPrice(1);
  std::vector<uint8_t> expected_data1 = {3, 1, 0, 0, 0, 0, 0, 0, 0};
  EXPECT_EQ(instruction,
            SolanaInstruction(mojom::kSolanaComputeBudgetProgramId, {},
                              base::span<const uint8_t>(expected_data1)));

  instruction = SetComputeUnitPrice(99);
  std::vector<uint8_t> expected_data2 = {3, 99, 0, 0, 0, 0, 0, 0, 0};
  EXPECT_EQ(instruction,
            SolanaInstruction(mojom::kSolanaComputeBudgetProgramId, {},
                              base::span<const uint8_t>(expected_data2)));
}

}  // namespace compute_budget_program

}  // namespace brave_wallet::solana
