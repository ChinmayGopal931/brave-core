/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

// The functions of shield.h for unit tests. Their answers hold what they got.

#include <cstddef>
#include <cstdint>
#include <set>
#include <string>
#include <string_view>
#include <utility>

#include "base/strings/string_number_conversions.h"

// Libraries of the browser hide their functions by default.
#pragma GCC visibility push(default)
#include "brave/extras/private-usdc/include/shield.h"
#pragma GCC visibility pop

struct ShieldWallet {
  std::string key;
  std::string config;
  // The names of the circuits.
  std::set<std::string> provers;
  mutable std::string answer;
};

namespace {

// Wallets and answers that weren't given back.
int g_in_use = 0;

char* Answer(const ShieldWallet* wallet, std::string json) {
  ++g_in_use;
  wallet->answer = std::move(json);
  return wallet->answer.data();
}

std::string MakeRequest(const std::string& body) {
  return R"({"method": "POST", "url": "node", "headers": {}, "body": ")" +
         body + R"("})";
}

std::string_view ToStringView(const uint8_t* data, size_t size) {
  return std::string_view(reinterpret_cast<const char*>(data), size);
}

}  // namespace

ShieldWallet* shield_new(const uint8_t key[32], const char* config) {
  // The next wallet shows whether everything was given back.
  if (g_in_use > 0 || (config && std::string_view(config) == "invalid")) {
    return nullptr;
  }
  ++g_in_use;
  return new ShieldWallet{.key = std::string(ToStringView(key, 32)),
                          .config = config ? config : "none"};
}

void shield_delete(ShieldWallet* wallet) {
  --g_in_use;
  delete wallet;
}

void shield_free(char* text) {
  if (text) {
    --g_in_use;
  }
}

char* shield_sync(ShieldWallet* wallet, const char* answers) {
  return Answer(wallet, R"({"requests": [)" +
                            MakeRequest(answers ? answers : "start") + "]}");
}

char* shield_balance(const ShieldWallet* wallet) {
  return Answer(wallet, R"({"ready": ")" + wallet->key + R"(", "waiting": ")" +
                            wallet->config + R"(", "notes": [], )" +
                            R"("listsMatchChain": true, )" +
                            R"("minimumDeposit": "1", "depositFeeBps": 1})");
}

char* shield_deposit(const ShieldWallet* wallet, const char* amount) {
  const std::string to = amount;
  if (to == "no answer") {
    return nullptr;
  }
  return Answer(wallet, R"({"transactions": [{"to": ")" + to +
                            R"(", "data": "0x"}])" +
                            (to == "error" ? R"(, "error": "")" : "") + "}");
}

char* shield_quote(const ShieldWallet* wallet,
                   const char* to,
                   const char* amount) {
  return Answer(wallet, MakeRequest(std::string(to) + " " + amount));
}

char* shield_load_prover(ShieldWallet* wallet,
                         const char* circuit,
                         const uint8_t* zkey,
                         size_t zkey_len,
                         const uint8_t* wasm,
                         size_t wasm_len) {
  if (ToStringView(zkey, zkey_len) != "proving key" ||
      ToStringView(wasm, wasm_len) != "witness program") {
    return Answer(wallet, R"({"error": ""})");
  }
  wallet->provers.insert(circuit);
  return Answer(wallet, "{}");
}

char* shield_withdraw(const ShieldWallet* wallet,
                      const char* to,
                      const char* amount,
                      const char* quote) {
  return Answer(
      wallet,
      R"({"receives": ")" +
          std::string(wallet->provers.contains("withdraw") ? amount : "0") +
          R"(", "fee": ")" + quote + R"(", "request": )" + MakeRequest(to) +
          "}");
}

char* shield_exit(const ShieldWallet* wallet, uint64_t deposit) {
  return Answer(wallet, wallet->provers.contains("commitment")
                            ? R"({"to": ")" + base::NumberToString(deposit) +
                                  R"(", "data": "0x"})"
                            : R"({"error": ""})");
}
