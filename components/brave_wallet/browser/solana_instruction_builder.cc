/* Copyright (c) 2022 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/solana_instruction_builder.h"

#include <array>
#include <optional>
#include <utility>

#include "base/check.h"
#include "base/containers/span.h"
#include "base/containers/span_writer.h"
#include "base/numerics/byte_conversions.h"
#include "base/numerics/safe_conversions.h"
#include "brave/components/brave_wallet/browser/simple_hash_client.h"
#include "brave/components/brave_wallet/browser/solana_account_meta.h"
#include "brave/components/brave_wallet/browser/solana_instruction.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/brave_wallet_constants.h"
#include "brave/components/brave_wallet/common/encoding_utils.h"
#include "brave/components/brave_wallet/common/solana_address.h"

namespace brave_wallet::solana {

using mojom::SolanaComputeBudgetInstruction::kSetComputeUnitLimit;
using mojom::SolanaComputeBudgetInstruction::kSetComputeUnitPrice;
using mojom::SolanaStakeInstruction::kDeactivate;
using mojom::SolanaStakeInstruction::kDelegateStake;
using mojom::SolanaStakeInstruction::kInitialize;
using mojom::SolanaStakeInstruction::kWithdraw;
using mojom::SolanaSystemInstruction::kCreateAccountWithSeed;
using mojom::SolanaSystemInstruction::kTransfer;
using mojom::SolanaTokenInstruction::kRevoke;
using mojom::SolanaTokenInstruction::kTransferChecked;

namespace system_program {

// Transfer lamports from funding account (from) to recipient account (to).
// Account references:
//   0. Funding account [signer, writable].
//   1. Recipient account [non-signer, writable].
// Instruction data: u32 instruction index and u64 lamport.
std::optional<SolanaInstruction> Transfer(const std::string& from_pubkey,
                                          const std::string& to_pubkey,
                                          uint64_t lamport) {
  if (from_pubkey.empty() || to_pubkey.empty()) {
    return std::nullopt;
  }

  // Instruction data is consisted of u32 instruction index and u64 lamport.
  std::array<uint8_t, 12> instruction_data;
  auto span_writer = base::SpanWriter(base::span(instruction_data));
  span_writer.WriteU32LittleEndian(base::checked_cast<uint32_t>(kTransfer));
  span_writer.WriteU64LittleEndian(lamport);
  CHECK(span_writer.remaining_span().empty());

  return SolanaInstruction(
      mojom::kSolanaSystemProgramId,
      std::vector<SolanaAccountMeta>(
          {SolanaAccountMeta(from_pubkey, std::nullopt, true, true),
           SolanaAccountMeta(to_pubkey, std::nullopt, false, true)}),
      instruction_data);
}

// Creates an account at an address which is derived from the funding account.
// Account references:
//   0. Funding account [signer, writable].
//   1. Created account [non-signer, writable].
// Instruction data: u32 instruction index, pubkey of the funding account, seed
// with its u64 length, u64 lamports, u64 space and pubkey of the program that
// owns the account.
std::optional<SolanaInstruction> CreateAccountWithSeed(
    const std::string& from_pubkey,
    const std::string& new_account_pubkey,
    std::string_view seed,
    uint64_t lamports,
    uint64_t space,
    const std::string& owner_program_id) {
  const auto from = SolanaAddress::FromBase58(from_pubkey);
  const auto owner_program = SolanaAddress::FromBase58(owner_program_id);
  if (!from || !owner_program || new_account_pubkey.empty()) {
    return std::nullopt;
  }

  std::vector<uint8_t> instruction_data(sizeof(uint32_t) +
                                        3 * sizeof(uint64_t) +
                                        2 * kSolanaPubkeySize + seed.size());
  auto span_writer = base::SpanWriter(base::span(instruction_data));
  span_writer.WriteU32LittleEndian(
      base::checked_cast<uint32_t>(kCreateAccountWithSeed));
  span_writer.Write(from->bytes());
  span_writer.WriteU64LittleEndian(seed.size());
  span_writer.Write(base::as_byte_span(seed));
  span_writer.WriteU64LittleEndian(lamports);
  span_writer.WriteU64LittleEndian(space);
  span_writer.Write(owner_program->bytes());
  CHECK(span_writer.remaining_span().empty());

  return SolanaInstruction(
      mojom::kSolanaSystemProgramId,
      std::vector<SolanaAccountMeta>(
          {SolanaAccountMeta(from_pubkey, std::nullopt, true, true),
           SolanaAccountMeta(new_account_pubkey, std::nullopt, false, true)}),
      instruction_data);
}

}  // namespace system_program

namespace stake_program {

// Account references:
//   0. Stake account [non-signer, writable].
//   1. Rent sysvar [non-signer, readonly].
// Instruction data: u32 instruction index, pubkeys that may change the stake
// and withdraw it, and a lockup (i64 timestamp, u64 epoch, custodian pubkey).
std::optional<SolanaInstruction> Initialize(
    const std::string& stake_account_pubkey,
    const std::string& owner_pubkey) {
  const auto owner = SolanaAddress::FromBase58(owner_pubkey);
  if (!owner || stake_account_pubkey.empty()) {
    return std::nullopt;
  }

  std::array<uint8_t, 116> instruction_data = {};
  auto span_writer = base::SpanWriter(base::span(instruction_data));
  span_writer.WriteU32LittleEndian(base::checked_cast<uint32_t>(kInitialize));
  span_writer.Write(owner->bytes());
  span_writer.Write(owner->bytes());
  // There is no lockup, so everything that is left stays zero.

  return SolanaInstruction(
      mojom::kSolanaStakeProgramId,
      std::vector<SolanaAccountMeta>(
          {SolanaAccountMeta(stake_account_pubkey, std::nullopt, false, true),
           SolanaAccountMeta(mojom::kSolanaSysvarRentProgramId, std::nullopt,
                             false, false)}),
      instruction_data);
}

// Account references:
//   0. Stake account [non-signer, writable].
//   1. Vote account of the validator [non-signer, readonly].
//   2. Clock sysvar [non-signer, readonly].
//   3. Stake history sysvar [non-signer, readonly].
//   4. Stake config, which the program ignores [non-signer, readonly].
//   5. Owner of the stake [signer, readonly].
// Instruction data: u32 instruction index.
std::optional<SolanaInstruction> DelegateStake(
    const std::string& stake_account_pubkey,
    const std::string& vote_account_pubkey,
    const std::string& owner_pubkey) {
  if (stake_account_pubkey.empty() || vote_account_pubkey.empty() ||
      owner_pubkey.empty()) {
    return std::nullopt;
  }

  return SolanaInstruction(
      mojom::kSolanaStakeProgramId,
      std::vector<SolanaAccountMeta>(
          {SolanaAccountMeta(stake_account_pubkey, std::nullopt, false, true),
           SolanaAccountMeta(vote_account_pubkey, std::nullopt, false, false),
           SolanaAccountMeta(mojom::kSolanaSysvarClockProgramId, std::nullopt,
                             false, false),
           SolanaAccountMeta(mojom::kSolanaSysvarStakeHistoryProgramId,
                             std::nullopt, false, false),
           SolanaAccountMeta(mojom::kSolanaStakeConfigId, std::nullopt, false,
                             false),
           SolanaAccountMeta(owner_pubkey, std::nullopt, true, false)}),
      base::U32ToLittleEndian(base::checked_cast<uint32_t>(kDelegateStake)));
}

// Account references:
//   0. Stake account [non-signer, writable].
//   1. Clock sysvar [non-signer, readonly].
//   2. Owner of the stake [signer, readonly].
// Instruction data: u32 instruction index.
std::optional<SolanaInstruction> Deactivate(
    const std::string& stake_account_pubkey,
    const std::string& owner_pubkey) {
  if (stake_account_pubkey.empty() || owner_pubkey.empty()) {
    return std::nullopt;
  }

  return SolanaInstruction(
      mojom::kSolanaStakeProgramId,
      std::vector<SolanaAccountMeta>(
          {SolanaAccountMeta(stake_account_pubkey, std::nullopt, false, true),
           SolanaAccountMeta(mojom::kSolanaSysvarClockProgramId, std::nullopt,
                             false, false),
           SolanaAccountMeta(owner_pubkey, std::nullopt, true, false)}),
      base::U32ToLittleEndian(base::checked_cast<uint32_t>(kDeactivate)));
}

// Account references:
//   0. Stake account [non-signer, writable].
//   1. Recipient, here always the owner of the stake [writable].
//   2. Clock sysvar [non-signer, readonly].
//   3. Stake history sysvar [non-signer, readonly].
//   4. Owner of the stake [signer, readonly].
// Instruction data: u32 instruction index and u64 lamports.
std::optional<SolanaInstruction> Withdraw(
    const std::string& stake_account_pubkey,
    const std::string& owner_pubkey,
    uint64_t lamports) {
  if (stake_account_pubkey.empty() || owner_pubkey.empty()) {
    return std::nullopt;
  }

  std::array<uint8_t, 12> instruction_data;
  auto span_writer = base::SpanWriter(base::span(instruction_data));
  span_writer.WriteU32LittleEndian(base::checked_cast<uint32_t>(kWithdraw));
  span_writer.WriteU64LittleEndian(lamports);
  CHECK(span_writer.remaining_span().empty());

  return SolanaInstruction(
      mojom::kSolanaStakeProgramId,
      std::vector<SolanaAccountMeta>(
          {SolanaAccountMeta(stake_account_pubkey, std::nullopt, false, true),
           SolanaAccountMeta(owner_pubkey, std::nullopt, false, true),
           SolanaAccountMeta(mojom::kSolanaSysvarClockProgramId, std::nullopt,
                             false, false),
           SolanaAccountMeta(mojom::kSolanaSysvarStakeHistoryProgramId,
                             std::nullopt, false, false),
           SolanaAccountMeta(owner_pubkey, std::nullopt, true, false)}),
      instruction_data);
}

}  // namespace stake_program

namespace spl_token_program {

// Transfers amount of tokens from source account to destination either
// directly or via a delegate.
// Account references for single owner/delegate:
//   0. Source account [non-signer, writable].
//   1. The token mint [non-signer, readonly].
//   2. Destination account [non-signer, writable].
//   3. Authority account (source account's owner/delegate) [signer, readonly]
// Account references for multisignature owner/delegate:
//   0. Source account [non-signer, writable].
//   1. The token mint [non-signer, readonly].
//   2. Destination account [non-signer, writable].
//   3. Authority account (source account's multisignature owner/delegate)
//      [non-signer, readonly]
//   4~4+M. M signer accounts [signer, readonly].
// Instruction data: u8 instruction index and u64 amount.
std::optional<SolanaInstruction> TransferChecked(
    const std::string& token_program_id,
    const std::string& source_pubkey,
    const std::string& mint_address,
    const std::string& destination_pubkey,
    const std::string& authority_pubkey,
    const std::vector<std::string>& signer_pubkeys,
    uint64_t amount,
    uint8_t decimals) {
  if (token_program_id.empty() || source_pubkey.empty() ||
      mint_address.empty() || destination_pubkey.empty() ||
      authority_pubkey.empty()) {
    return std::nullopt;
  }

  // Instruction data is consisted of u8 instruction index and u64 amount.
  std::array<uint8_t, 10> instruction_data;
  auto span_writer = base::SpanWriter(base::span(instruction_data));
  span_writer.WriteU8LittleEndian(
      base::checked_cast<uint8_t>(kTransferChecked));
  span_writer.WriteU64LittleEndian(amount);
  span_writer.WriteU8LittleEndian(decimals);
  CHECK(span_writer.remaining_span().empty());

  std::vector<SolanaAccountMeta> account_metas = {
      SolanaAccountMeta(source_pubkey, std::nullopt, false, true),
      SolanaAccountMeta(mint_address, std::nullopt, false, false),
      SolanaAccountMeta(destination_pubkey, std::nullopt, false, true),
      SolanaAccountMeta(authority_pubkey, std::nullopt, signer_pubkeys.empty(),
                        false)};

  for (const auto& signer_pubkey : signer_pubkeys) {
    account_metas.emplace_back(signer_pubkey, std::nullopt, true, false);
  }

  return SolanaInstruction(token_program_id, std::move(account_metas),
                           instruction_data);
}

// Removes the delegate of a token account.
// Account references:
//   0. Source account [non-signer, writable].
//   1. Source account's owner [signer, readonly].
// Instruction data: u8 instruction index.
std::optional<SolanaInstruction> Revoke(const std::string& token_program_id,
                                        const std::string& source_pubkey,
                                        const std::string& owner_pubkey) {
  if (token_program_id.empty() || source_pubkey.empty() ||
      owner_pubkey.empty()) {
    return std::nullopt;
  }

  return SolanaInstruction(
      token_program_id,
      std::vector<SolanaAccountMeta>(
          {SolanaAccountMeta(source_pubkey, std::nullopt, false, true),
           SolanaAccountMeta(owner_pubkey, std::nullopt, true, false)}),
      std::array<uint8_t, 1>{base::checked_cast<uint8_t>(kRevoke)});
}

}  // namespace spl_token_program

namespace spl_associated_token_account_program {

// Create an associated token account for the given wallet address and token
// mint.
// Account references:
// 0. Funding account (must be a system account) [signer, writeable].
// 1. Associated token account address to be created [non-signer, writable].
// 2. Wallet address for the new associated token account [non-signer,
//    readonly].
// 3. The token mint for the new associated token account [non-signer,
//    readonly].
// 4. System program [non-signer, readonly].
// 5. SPL Token program [non-signer, readonly].
// Ref:
// https://docs.rs/spl-associated-token-account/1.1.2/spl_associated_token_account/instruction/enum.AssociatedTokenAccountInstruction.html#variant.Create
std::optional<SolanaInstruction> CreateAssociatedTokenAccount(
    const std::string& token_program_id,
    const std::string& funding_address,
    const std::string& wallet_address,
    const std::string& associated_token_account_address,
    const std::string& spl_token_mint_address) {
  if (token_program_id.empty() || funding_address.empty() ||
      wallet_address.empty() || associated_token_account_address.empty() ||
      spl_token_mint_address.empty()) {
    return std::nullopt;
  }

  std::vector<SolanaAccountMeta> account_metas = {
      SolanaAccountMeta(funding_address, std::nullopt, true, true),
      SolanaAccountMeta(associated_token_account_address, std::nullopt, false,
                        true),
      SolanaAccountMeta(wallet_address, std::nullopt, false, false),
      SolanaAccountMeta(spl_token_mint_address, std::nullopt, false, false),
      SolanaAccountMeta(mojom::kSolanaSystemProgramId, std::nullopt, false,
                        false),
      SolanaAccountMeta(token_program_id, std::nullopt, false, false)};
  return SolanaInstruction(mojom::kSolanaAssociatedTokenProgramId,
                           std::move(account_metas), std::vector<uint8_t>());
}

}  // namespace spl_associated_token_account_program

namespace compute_budget_program {

// Set the compute unit limit for transaction execution.
// https://docs.rs/solana-sdk/1.18.14/src/solana_sdk/compute_budget.rs.html#33
SolanaInstruction SetComputeUnitLimit(uint32_t units) {
  std::array<uint8_t, 5> instruction_data;
  auto span_writer = base::SpanWriter(base::span(instruction_data));
  span_writer.WriteU8LittleEndian(
      base::checked_cast<uint8_t>(kSetComputeUnitLimit));
  span_writer.WriteU32LittleEndian(units);
  CHECK(span_writer.remaining_span().empty());

  return SolanaInstruction(mojom::kSolanaComputeBudgetProgramId, {},
                           instruction_data);
}

// Set the compute unit price for transaction execution.
// https://docs.rs/solana-sdk/1.18.14/src/solana_sdk/compute_budget.rs.html#36
SolanaInstruction SetComputeUnitPrice(uint64_t price) {
  std::array<uint8_t, 9> instruction_data;
  auto span_writer = base::SpanWriter(base::span(instruction_data));
  span_writer.WriteU8LittleEndian(
      base::checked_cast<uint8_t>(kSetComputeUnitPrice));
  span_writer.WriteU64LittleEndian(price);
  CHECK(span_writer.remaining_span().empty());

  return SolanaInstruction(mojom::kSolanaComputeBudgetProgramId, {},
                           instruction_data);
}

}  // namespace compute_budget_program

namespace bubblegum_program {

std::optional<SolanaInstruction> Transfer(
    uint32_t canopy_depth,
    const std::string& tree_authority,
    const std::string& new_leaf_owner,
    const SolCompressedNftProofData& proof) {
  const std::string log_wrapper = "noopb9bkMVfRPU8AsbpTUg8AQkHtKwMYZiFUjNRtMmV";

  // Init instruction data with the instruction discriminator.
  std::array<uint8_t, 116> instruction_data;
  auto span_writer = base::SpanWriter(base::span(instruction_data));

  span_writer.Write(kTransferInstructionDiscriminator);

  std::vector<uint8_t> root_bytes;
  if (!Base58Decode(proof.root, &root_bytes, kSolanaHashSize)) {
    return std::nullopt;
  }
  span_writer.Write(root_bytes);

  std::vector<uint8_t> data_hash_bytes;
  if (!Base58Decode(proof.data_hash, &data_hash_bytes, kSolanaHashSize)) {
    return std::nullopt;
  }
  span_writer.Write(data_hash_bytes);

  std::vector<uint8_t> creator_hash_bytes;
  if (!Base58Decode(proof.creator_hash, &creator_hash_bytes, kSolanaHashSize)) {
    return std::nullopt;
  }
  span_writer.Write(creator_hash_bytes);

  // Nonce
  // Use leaf.index for nonce like the example
  // https://solana.com/developers/guides/javascript/compressed-nfts#build-the-transfer-instruction
  span_writer.WriteU64LittleEndian(proof.leaf_index);

  // Index
  span_writer.WriteU32LittleEndian(proof.leaf_index);

  CHECK(span_writer.remaining_span().empty());

  // Create account metas.
  std::vector<SolanaAccountMeta> account_metas({
      SolanaAccountMeta(tree_authority, std::nullopt, false, false),
      SolanaAccountMeta(proof.owner, std::nullopt, false, false),
      SolanaAccountMeta(proof.owner, std::nullopt, false, false),
      SolanaAccountMeta(new_leaf_owner, std::nullopt, false, false),
      SolanaAccountMeta(proof.merkle_tree, std::nullopt, false, true),
      SolanaAccountMeta(log_wrapper, std::nullopt, false, false),
      SolanaAccountMeta(mojom::kSolanaAccountCompressionProgramId, std::nullopt,
                        false, false),
      SolanaAccountMeta(mojom::kSolanaSystemProgramId, std::nullopt, false,
                        false),
  });

  // Add on the slice of our proof
  if (proof.proof.size() < canopy_depth) {
    return std::nullopt;
  }
  for (auto& proof_item :
       base::span(proof.proof).first(proof.proof.size() - proof.canopy_depth)) {
    account_metas.emplace_back(proof_item, std::nullopt, false, false);
  }

  return SolanaInstruction(mojom::kSolanaBubbleGumProgramId,
                           std::move(account_metas), instruction_data);
}

}  // namespace bubblegum_program

}  // namespace brave_wallet::solana
