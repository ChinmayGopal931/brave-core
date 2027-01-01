/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_TOUCH_ID_WALLET_TOUCH_ID_HANDLER_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_TOUCH_ID_WALLET_TOUCH_ID_HANDLER_H_

#include <memory>
#include <optional>
#include <string>

#include "base/memory/raw_ref.h"
#include "base/memory/weak_ptr.h"
#include "base/types/expected.h"
#include "base/values.h"
#include "brave/components/brave_wallet/browser/touch_id/touch_id_cipher.h"
#include "brave/components/brave_wallet/common/wallet_touch_id.mojom.h"
#include "mojo/public/cpp/bindings/pending_receiver.h"
#include "mojo/public/cpp/bindings/receiver.h"

class PrefService;

namespace brave_wallet {

class KeyringService;

// Lets the user unlock the wallet with Touch ID instead of the password. The
// preferences keep the password as `cipher` encrypts it.
class WalletTouchIdHandler : public mojom::WalletTouchIdHandler {
 public:
  WalletTouchIdHandler(
      mojo::PendingReceiver<mojom::WalletTouchIdHandler> receiver,
      KeyringService& keyring_service,
      PrefService& prefs,
      std::unique_ptr<TouchIdCipher> cipher);

  WalletTouchIdHandler(const WalletTouchIdHandler&) = delete;
  WalletTouchIdHandler& operator=(const WalletTouchIdHandler&) = delete;

  ~WalletTouchIdHandler() override;

  // mojom::WalletTouchIdHandler:
  void GetStatus(GetStatusCallback callback) override;
  void Enable(const std::string& password, EnableCallback callback) override;
  void Disable(DisableCallback callback) override;
  void Unlock(UnlockCallback callback) override;

 private:
  void OnPasswordValidated(const std::string& password,
                           EnableCallback callback,
                           bool is_valid);
  void OnPasswordEncrypted(EnableCallback callback,
                           std::optional<base::DictValue> encrypted_password);
  void OnPasswordDecrypted(
      UnlockCallback callback,
      base::expected<std::string, TouchIdCipher::DecryptError> password);

  void ForgetPassword();

  const raw_ref<KeyringService> keyring_service_;
  const raw_ref<PrefService> prefs_;
  const std::unique_ptr<TouchIdCipher> cipher_;
  mojo::Receiver<mojom::WalletTouchIdHandler> receiver_;
  base::WeakPtrFactory<WalletTouchIdHandler> weak_ptr_factory_{this};
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_TOUCH_ID_WALLET_TOUCH_ID_HANDLER_H_
