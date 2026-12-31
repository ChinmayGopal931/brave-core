/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/stealth_wallet_library.h"

#include <utility>

#include "base/compiler_specific.h"
#include "base/containers/span.h"
#include "base/json/json_writer.h"
#include "base/native_library.h"
#include "base/strings/strcat.h"
#include "brave/components/brave_wallet/common/eth_address.h"
#include "brave/components/brave_wallet/common/hex_utils.h"
#include "brave/extras/stealth/include/stealth.h"
#include "crypto/secure_util.h"

namespace brave_wallet {

namespace {

void CollectAccount(void* context,
                    const WalletStealthAddress* address,
                    const WalletStealthKey* key) {
  auto account = std::make_unique<StealthAccount>();
  account->address = EthAddress::FromBytes(*address).ToChecksumAddress();
  base::span(account->key).copy_from(*key);
  static_cast<StealthAccounts*>(context)->push_back(std::move(account));
}

}  // namespace

StealthAccount::StealthAccount() = default;
StealthAccount::~StealthAccount() {
  crypto::SecureZeroBuffer(key);
}

StealthWalletLibrary::StealthWalletLibrary(const base::FilePath& directory,
                                           std::vector<uint8_t> secret)
    : library_(
          directory.AppendASCII(base::GetNativeLibraryName("wallet_stealth"))),
      secret_(std::move(secret)) {}

StealthWalletLibrary::~StealthWalletLibrary() {
  crypto::SecureZeroBuffer(secret_);
}

DISABLE_CFI_DLSYM
std::optional<std::string> StealthWalletLibrary::GetMetaAddress() {
  if (!library_.is_valid() || secret_.size() != sizeof(WalletStealthKey)) {
    return std::nullopt;
  }
  auto meta = reinterpret_cast<decltype(&wallet_stealth_meta)>(
      library_.GetFunctionPointer("wallet_stealth_meta"));
  WalletStealthMeta bytes;
  // Never offer an ID if the matching scanner is missing.
  if (!meta || !library_.GetFunctionPointer("wallet_stealth_scan") ||
      !meta(secret_.data(), &bytes)) {
    return std::nullopt;
  }
  return base::StrCat({"st:eth:", ToHex(bytes)});
}

DISABLE_CFI_DLSYM
std::optional<StealthAccounts>
StealthWalletLibrary::Scan(uint32_t from, uint32_t to, base::ListValue logs) {
  if (!library_.is_valid() || secret_.size() != sizeof(WalletStealthKey)) {
    return std::nullopt;
  }
  auto scan = reinterpret_cast<decltype(&wallet_stealth_scan)>(
      library_.GetFunctionPointer("wallet_stealth_scan"));
  auto json = base::WriteJson(logs);
  StealthAccounts accounts;
  if (!scan || !json ||
      !scan(secret_.data(), from, to, base::as_byte_span(*json).data(),
            json->size(), &accounts, &CollectAccount)) {
    return std::nullopt;
  }
  return accounts;
}

}  // namespace brave_wallet
