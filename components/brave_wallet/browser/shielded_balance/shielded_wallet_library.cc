/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet_library.h"

#include <cstddef>
#include <optional>
#include <string>
#include <type_traits>
#include <vector>

#include "base/check_op.h"
#include "base/compiler_specific.h"
#include "base/containers/flat_set.h"
#include "base/containers/to_vector.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/json/json_reader.h"
#include "base/logging.h"
#include "base/memory/raw_ptr.h"
#include "base/native_library.h"
#include "base/scoped_native_library.h"
#include "base/task/thread_pool.h"
#include "base/values.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet_json.h"
#include "brave/components/brave_wallet/common/wallet_shield.mojom.h"
#include "brave/extras/private-usdc/include/shield.h"
#include "crypto/secure_util.h"

namespace brave_wallet {

namespace {

constexpr size_t kKeySize = 32;

// Files in the directory of the library.
constexpr char kConfigFile[] = "config.json";

// The proofs that the library makes. Each one has a proving key and a witness
// program with this name.
constexpr char kPaymentCircuit[] = "withdraw";
constexpr char kExitCircuit[] = "commitment";

struct Functions {
  decltype(&shield_new) create = nullptr;
  decltype(&shield_delete) destroy = nullptr;
  decltype(&shield_free) free_text = nullptr;
  decltype(&shield_sync) sync = nullptr;
  decltype(&shield_balance) balance = nullptr;
  decltype(&shield_deposit) deposit = nullptr;
  decltype(&shield_quote) quote = nullptr;
  decltype(&shield_load_prover) load_prover = nullptr;
  decltype(&shield_withdraw) withdraw = nullptr;
  decltype(&shield_exit) exit = nullptr;
};

template <typename Function>
bool FindFunction(const base::ScopedNativeLibrary& library,
                  const char* name,
                  Function*& function) {
  function = reinterpret_cast<Function*>(library.GetFunctionPointer(name));
  return !!function;
}

// Returns false if one of the functions is missing.
bool FindFunctions(const base::ScopedNativeLibrary& library,
                   Functions& functions) {
  return FindFunction(library, "shield_new", functions.create) &&
         FindFunction(library, "shield_delete", functions.destroy) &&
         FindFunction(library, "shield_free", functions.free_text) &&
         FindFunction(library, "shield_sync", functions.sync) &&
         FindFunction(library, "shield_balance", functions.balance) &&
         FindFunction(library, "shield_deposit", functions.deposit) &&
         FindFunction(library, "shield_quote", functions.quote) &&
         FindFunction(library, "shield_load_prover", functions.load_prover) &&
         FindFunction(library, "shield_withdraw", functions.withdraw) &&
         FindFunction(library, "shield_exit", functions.exit);
}

class ShieldedWalletLibrary : public ShieldedWallet {
 public:
  DISABLE_CFI_DLSYM
  ShieldedWalletLibrary(const base::FilePath& dir, std::vector<uint8_t> key)
      : dir_(dir),
        library_(dir.AppendASCII(base::GetNativeLibraryName("shield"))) {
    CHECK_EQ(key.size(), kKeySize);
    if (FindFunctions(library_, functions_)) {
      std::string config;
      const bool has_config =
          base::ReadFileToString(dir.AppendASCII(kConfigFile), &config);
      wallet_ =
          functions_.create(key.data(), has_config ? config.c_str() : nullptr);
      DVLOG_IF(1, !wallet_) << kConfigFile << " can't be used";
    } else {
      DVLOG(1) << "The library can't be used: "
               << library_.GetError()->ToString();
    }
    crypto::SecureZeroBuffer(key);
  }

  ShieldedWalletLibrary(const ShieldedWalletLibrary&) = delete;
  ShieldedWalletLibrary& operator=(const ShieldedWalletLibrary&) = delete;

  DISABLE_CFI_DLSYM
  ~ShieldedWalletLibrary() override {
    if (wallet_) {
      functions_.destroy(wallet_.ExtractAsDangling());
    }
  }

  // ShieldedWallet:
  std::optional<Requests> StartSync() override {
    return Call(functions_.sync, nullptr).and_then(&ParseShieldedSyncRequests);
  }

  std::optional<Requests> ContinueSync(const Answers& answers) override {
    return Call(functions_.sync, ToShieldedAnswersJson(answers).c_str())
        .and_then(&ParseShieldedSyncRequests);
  }

  mojom::ShieldedBalancePtr GetBalance() override {
    const auto response = Call(functions_.balance);
    return response ? ParseShieldedBalance(*response) : nullptr;
  }

  std::vector<mojom::ShieldTransactionPtr> CreateDeposit(
      const std::string& amount) override {
    const auto response = Call(functions_.deposit, amount.c_str());
    return response ? ParseShieldedDeposit(*response)
                    : std::vector<mojom::ShieldTransactionPtr>();
  }

  mojom::ShieldTransactionPtr CreateExit(uint32_t deposit) override {
    if (!LoadProver(kExitCircuit)) {
      return nullptr;
    }
    const auto response = Call(functions_.exit, deposit);
    return response ? ParseShieldTransaction(*response) : nullptr;
  }

  std::optional<ShieldedRequest> CreateQuoteRequest(
      const std::string& to,
      const std::string& amount) override {
    return Call(functions_.quote, to.c_str(), amount.c_str())
        .and_then(&ParseShieldedRequest);
  }

  std::optional<PreparedShieldedPayment> CreatePayment(
      const std::string& to,
      const std::string& amount,
      const std::string& quote) override {
    if (!LoadProver(kPaymentCircuit)) {
      return std::nullopt;
    }
    return Call(functions_.withdraw, to.c_str(), amount.c_str(), quote.c_str())
        .and_then(&ParseShieldedPayment);
  }

 private:
  // Returns the answer of a function of the library, unless it is an error.
  template <typename Wallet, typename... Params>
  DISABLE_CFI_DLSYM std::optional<base::DictValue> Call(
      char* (*function)(Wallet*, Params...),
      std::type_identity_t<Params>... args) {
    if (!wallet_) {
      return std::nullopt;
    }
    char* text = function(wallet_, args...);
    auto response =
        base::JSONReader::ReadDict(text ? text : "", base::JSON_PARSE_RFC);
    functions_.free_text(text);
    const auto error = response ? response->FindStr("error") : std::nullopt;
    if (error) {
      DVLOG(1) << "The library failed: " << *error;
      return std::nullopt;
    }
    return response;
  }

  // Only the proofs need the files, and they are large.
  bool LoadProver(const std::string& circuit) {
    if (loaded_circuits_.contains(circuit)) {
      return true;
    }
    const auto proving_key =
        base::ReadFileToBytes(dir_.AppendASCII(circuit + ".zkey"));
    const auto witness_program =
        base::ReadFileToBytes(dir_.AppendASCII(circuit + ".wasm"));
    if (!proving_key || !witness_program) {
      DVLOG(1) << "The files for the proofs are missing";
      return false;
    }
    if (!Call(functions_.load_prover, circuit.c_str(), proving_key->data(),
              proving_key->size(), witness_program->data(),
              witness_program->size())) {
      return false;
    }
    loaded_circuits_.insert(circuit);
    return true;
  }

  const base::FilePath dir_;
  const base::ScopedNativeLibrary library_;
  Functions functions_;
  // Null if the library can't be used.
  raw_ptr<ShieldWallet> wallet_ = nullptr;
  base::flat_set<std::string> loaded_circuits_;
};

}  // namespace

base::SequenceBound<ShieldedWallet> LoadShieldedWallet(
    const base::FilePath& dir,
    base::span<const uint8_t> key) {
  return base::SequenceBound<ShieldedWalletLibrary>(
      base::ThreadPool::CreateSequencedTaskRunner(
          {base::MayBlock(), base::TaskPriority::USER_VISIBLE,
           base::TaskShutdownBehavior::SKIP_ON_SHUTDOWN}),
      dir, base::ToVector(key));
}

}  // namespace brave_wallet
