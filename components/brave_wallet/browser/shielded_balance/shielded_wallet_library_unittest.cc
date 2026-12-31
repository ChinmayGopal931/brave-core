/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet_library.h"

#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/base_paths.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/files/scoped_temp_dir.h"
#include "base/native_library.h"
#include "base/path_service.h"
#include "base/scoped_native_library.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "base/threading/sequence_bound.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"
#include "brave/components/brave_wallet/common/wallet_shield.mojom.h"
#include "testing/gmock/include/gmock/gmock.h"
#include "testing/gtest/include/gtest/gtest.h"

namespace brave_wallet {

using testing::IsEmpty;

namespace {

constexpr char kReceiver[] = "0x1111111111111111111111111111111111111111";

}  // namespace

// Uses the library of test_shield_library.cc.
class ShieldedWalletLibraryUnitTest : public testing::Test {
 public:
  void SetUp() override { ASSERT_TRUE(dir_.CreateUniqueTempDir()); }

 protected:
  base::FilePath library_path() {
    return dir_.GetPath().AppendASCII(base::GetNativeLibraryName("shield"));
  }

  void AddLibrary() {
    const auto exe_dir = base::PathService::CheckedGet(base::DIR_EXE);
    ASSERT_TRUE(base::CopyFile(
        exe_dir.AppendASCII(base::GetNativeLibraryName("test_shield_library")),
        library_path()));
  }

  void AddFile(std::string_view name, std::string_view text) {
    ASSERT_TRUE(base::WriteFile(dir_.GetPath().AppendASCII(name), text));
  }

  void AddProverFiles() {
    AddFile("withdraw.zkey", "proving key");
    AddFile("withdraw.wasm", "witness program");
    AddFile("commitment.zkey", "proving key");
    AddFile("commitment.wasm", "witness program");
  }

  void LoadWallet() {
    wallet_.SynchronouslyResetForTest();
    wallet_ = LoadShieldedWallet(dir_.GetPath(), std::vector<uint8_t>(32, 'k'));
  }

  template <typename Result, typename... Params, typename... Args>
  Result Call(Result (ShieldedWallet::*method)(Params...), Args... args) {
    base::test::TestFuture<Result> result;
    if constexpr (sizeof...(args) == 0) {
      wallet_.AsyncCall(method).Then(result.GetCallback());
    } else {
      wallet_.AsyncCall(method).WithArgs(args...).Then(result.GetCallback());
    }
    return result.Take();
  }

  void ExpectAllCallsFail() {
    EXPECT_FALSE(Call(&ShieldedWallet::StartSync));
    EXPECT_FALSE(
        Call(&ShieldedWallet::ContinueSync, ShieldedWallet::Answers{"{}"}));
    EXPECT_FALSE(Call(&ShieldedWallet::GetBalance));
    EXPECT_THAT(Call(&ShieldedWallet::CreateDeposit, "100"), IsEmpty());
    EXPECT_FALSE(Call(&ShieldedWallet::CreateExit, 1u));
    EXPECT_FALSE(Call(&ShieldedWallet::CreateQuoteRequest, kReceiver, "100"));
    EXPECT_FALSE(Call(&ShieldedWallet::CreatePayment, kReceiver, "100", "1"));
  }

  base::test::TaskEnvironment task_environment_;
  base::ScopedTempDir dir_;
  base::SequenceBound<ShieldedWallet> wallet_;
};

TEST_F(ShieldedWalletLibraryUnitTest, AllCallsFailWithoutUsableLibrary) {
  AddProverFiles();
  LoadWallet();
  ExpectAllCallsFail();

  AddFile(library_path().BaseName().MaybeAsASCII(), "not a library");
  LoadWallet();
  ExpectAllCallsFail();
}

TEST_F(ShieldedWalletLibraryUnitTest, AllCallsFailWithInvalidConfig) {
  AddLibrary();
  AddProverFiles();
  AddFile("config.json", "invalid");
  LoadWallet();
  ExpectAllCallsFail();
}

TEST_F(ShieldedWalletLibraryUnitTest, PassesKeyAndConfig) {
  AddLibrary();
  LoadWallet();
  auto balance = Call(&ShieldedWallet::GetBalance);
  ASSERT_TRUE(balance);
  ASSERT_TRUE(balance->totals);
  EXPECT_EQ(balance->totals->ready, std::string(32, 'k'));
  EXPECT_EQ(balance->totals->waiting, "none");

  AddFile("config.json", "a config");
  LoadWallet();
  balance = Call(&ShieldedWallet::GetBalance);
  ASSERT_TRUE(balance);
  ASSERT_TRUE(balance->totals);
  EXPECT_EQ(balance->totals->waiting, "a config");
}

TEST_F(ShieldedWalletLibraryUnitTest, PassesArguments) {
  AddLibrary();
  AddProverFiles();
  LoadWallet();

  auto requests = Call(&ShieldedWallet::StartSync);
  ASSERT_TRUE(requests);
  ASSERT_EQ(requests->size(), 1u);
  EXPECT_EQ(requests->front().body, "start");
  requests = Call(&ShieldedWallet::ContinueSync,
                  ShieldedWallet::Answers{"1", std::nullopt});
  ASSERT_TRUE(requests);
  ASSERT_EQ(requests->size(), 1u);
  EXPECT_EQ(requests->front().body, "[1,null]");

  const auto transactions = Call(&ShieldedWallet::CreateDeposit, "100");
  ASSERT_EQ(transactions.size(), 1u);
  EXPECT_EQ(transactions[0]->to, "100");

  const auto exit = Call(&ShieldedWallet::CreateExit, 7u);
  ASSERT_TRUE(exit);
  EXPECT_EQ(exit->to, "7");

  const auto quote_request =
      Call(&ShieldedWallet::CreateQuoteRequest, kReceiver, "100");
  ASSERT_TRUE(quote_request);
  EXPECT_EQ(quote_request->body, std::string(kReceiver) + " 100");

  const auto prepared =
      Call(&ShieldedWallet::CreatePayment, kReceiver, "100", "1");
  ASSERT_TRUE(prepared);
  EXPECT_EQ(prepared->payment, mojom::ShieldedPayment::New("100", "1"));
  EXPECT_EQ(prepared->request.body, kReceiver);
}

TEST_F(ShieldedWalletLibraryUnitTest, PaymentNeedsProver) {
  AddLibrary();
  LoadWallet();
  auto can_pay = [&] {
    return Call(&ShieldedWallet::CreatePayment, kReceiver, "100", "1")
        .has_value();
  };
  EXPECT_FALSE(can_pay());

  AddFile("withdraw.zkey", "proving key");
  EXPECT_FALSE(can_pay());
  ASSERT_TRUE(base::DeleteFile(dir_.GetPath().AppendASCII("withdraw.zkey")));
  AddFile("withdraw.wasm", "another program");
  EXPECT_FALSE(can_pay());
  AddFile("withdraw.zkey", "proving key");
  EXPECT_FALSE(can_pay());
  AddProverFiles();
  EXPECT_TRUE(can_pay());

  // The files are only read once.
  AddFile("withdraw.wasm", "another program");
  EXPECT_TRUE(can_pay());
}

TEST_F(ShieldedWalletLibraryUnitTest, ExitNeedsItsOwnProver) {
  AddLibrary();
  AddFile("withdraw.zkey", "proving key");
  AddFile("withdraw.wasm", "witness program");
  LoadWallet();
  EXPECT_TRUE(Call(&ShieldedWallet::CreatePayment, kReceiver, "100", "1"));
  EXPECT_FALSE(Call(&ShieldedWallet::CreateExit, 1u));

  AddProverFiles();
  EXPECT_TRUE(Call(&ShieldedWallet::CreateExit, 1u));
}

TEST_F(ShieldedWalletLibraryUnitTest, FailsWithoutValidAnswer) {
  AddLibrary();
  LoadWallet();
  EXPECT_THAT(Call(&ShieldedWallet::CreateDeposit, "error"), IsEmpty());
  EXPECT_THAT(Call(&ShieldedWallet::CreateDeposit, "no answer"), IsEmpty());
}

TEST_F(ShieldedWalletLibraryUnitTest, GivesEverythingBack) {
  AddLibrary();
  // Otherwise a new wallet loads the library again, and it forgets the old one.
  const base::ScopedNativeLibrary library(library_path());
  LoadWallet();
  EXPECT_THAT(Call(&ShieldedWallet::CreateDeposit, "error"), IsEmpty());
  EXPECT_TRUE(Call(&ShieldedWallet::GetBalance));

  // The library refuses a new wallet while something is still in use.
  LoadWallet();
  EXPECT_TRUE(Call(&ShieldedWallet::GetBalance));
}

}  // namespace brave_wallet
