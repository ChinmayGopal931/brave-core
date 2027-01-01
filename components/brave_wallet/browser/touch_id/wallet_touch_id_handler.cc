/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/touch_id/wallet_touch_id_handler.h"

#include <utility>

#include "base/functional/bind.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "components/prefs/pref_service.h"

namespace brave_wallet {

WalletTouchIdHandler::WalletTouchIdHandler(
    mojo::PendingReceiver<mojom::WalletTouchIdHandler> receiver,
    KeyringService& keyring_service,
    PrefService& prefs,
    std::unique_ptr<TouchIdCipher> cipher)
    : keyring_service_(keyring_service),
      prefs_(prefs),
      cipher_(std::move(cipher)),
      receiver_(this, std::move(receiver)) {}

WalletTouchIdHandler::~WalletTouchIdHandler() = default;

void WalletTouchIdHandler::GetStatus(GetStatusCallback callback) {
  const bool is_available = cipher_->IsAvailable();
  std::move(callback).Run(
      is_available,
      is_available && !prefs_->GetDict(kBraveWalletTouchId).empty());
}

void WalletTouchIdHandler::Enable(const std::string& password,
                                  EnableCallback callback) {
  keyring_service_->ValidatePassword(
      password, base::BindOnce(&WalletTouchIdHandler::OnPasswordValidated,
                               weak_ptr_factory_.GetWeakPtr(), password,
                               std::move(callback)));
}

void WalletTouchIdHandler::Disable(DisableCallback callback) {
  ForgetPassword();
  std::move(callback).Run();
}

void WalletTouchIdHandler::Unlock(UnlockCallback callback) {
  const auto& encrypted_password = prefs_->GetDict(kBraveWalletTouchId);
  if (encrypted_password.empty()) {
    std::move(callback).Run(mojom::WalletTouchIdResult::kFailed);
    return;
  }
  cipher_->Decrypt(
      encrypted_password,
      base::BindOnce(&WalletTouchIdHandler::OnPasswordDecrypted,
                     weak_ptr_factory_.GetWeakPtr(), std::move(callback)));
}

void WalletTouchIdHandler::OnPasswordValidated(const std::string& password,
                                               EnableCallback callback,
                                               bool is_valid) {
  if (!is_valid) {
    std::move(callback).Run(false);
    return;
  }
  cipher_->Encrypt(
      password,
      base::BindOnce(&WalletTouchIdHandler::OnPasswordEncrypted,
                     weak_ptr_factory_.GetWeakPtr(), std::move(callback)));
}

void WalletTouchIdHandler::OnPasswordEncrypted(
    EnableCallback callback,
    std::optional<base::DictValue> encrypted_password) {
  // Another page can reset the wallet while the password is encrypted.
  if (!encrypted_password || !keyring_service_->IsWalletCreatedSync()) {
    std::move(callback).Run(false);
    return;
  }
  prefs_->SetDict(kBraveWalletTouchId, *std::move(encrypted_password));
  std::move(callback).Run(true);
}

void WalletTouchIdHandler::OnPasswordDecrypted(
    UnlockCallback callback,
    base::expected<std::string, TouchIdCipher::DecryptError> password) {
  if (!password.has_value() &&
      password.error() == TouchIdCipher::DecryptError::kCancelled) {
    std::move(callback).Run(mojom::WalletTouchIdResult::kCancelled);
    return;
  }
  if (!password.has_value() || !keyring_service_->UnlockSync(*password)) {
    ForgetPassword();
    std::move(callback).Run(mojom::WalletTouchIdResult::kFailed);
    return;
  }
  std::move(callback).Run(mojom::WalletTouchIdResult::kUnlocked);
}

void WalletTouchIdHandler::ForgetPassword() {
  // In a private window, ClearPref() would bring back the regular profile's
  // value.
  prefs_->SetDict(kBraveWalletTouchId, base::DictValue());
}

}  // namespace brave_wallet
