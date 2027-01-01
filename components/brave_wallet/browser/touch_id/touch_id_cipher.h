/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_TOUCH_ID_TOUCH_ID_CIPHER_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_TOUCH_ID_TOUCH_ID_CIPHER_H_

#include <memory>
#include <optional>
#include <string>

#include "base/functional/callback_forward.h"
#include "base/types/expected.h"
#include "base/values.h"

namespace brave_wallet {

// Encrypts a password so that only this Mac can decrypt it, and only after it
// recognized the user's fingerprint.
class TouchIdCipher {
 public:
  enum class DecryptError {
    // The user closed the prompt or the fingerprint wasn't recognized.
    kCancelled,
    // The password is lost, for example because a fingerprint was added.
    kFailed,
  };

  using EncryptCallback = base::OnceCallback<void(
      std::optional<base::DictValue> encrypted_password)>;
  using DecryptCallback = base::OnceCallback<void(
      base::expected<std::string, DecryptError> password)>;

  static std::unique_ptr<TouchIdCipher> Create();

  // Never opens a prompt. Decrypt() ends with `kCancelled` where it would.
  static std::unique_ptr<TouchIdCipher> CreateWithoutPromptForTesting();

  virtual ~TouchIdCipher() = default;

  virtual bool IsAvailable() = 0;

  // The result isn't secret, so it can be stored in the preferences.
  virtual void Encrypt(const std::string& password,
                       EncryptCallback callback) = 0;

  // Asks for the fingerprint. Cancels a prompt that is still open.
  virtual void Decrypt(const base::DictValue& encrypted_password,
                       DecryptCallback callback) = 0;
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_TOUCH_ID_TOUCH_ID_CIPHER_H_
