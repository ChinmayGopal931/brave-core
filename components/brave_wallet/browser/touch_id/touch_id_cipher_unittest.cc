/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/touch_id/touch_id_cipher.h"

#include <memory>
#include <optional>
#include <string>

#include "base/test/gmock_expected_support.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "base/types/expected.h"
#include "base/values.h"
#include "testing/gmock/include/gmock/gmock.h"
#include "testing/gtest/include/gtest/gtest.h"

namespace brave_wallet {

using base::test::ErrorIs;

// Uses the Secure Enclave of the Mac that runs the test.
class TouchIdCipherTest : public testing::Test {
 public:
  base::expected<std::string, TouchIdCipher::DecryptError> Decrypt(
      const base::DictValue& encrypted_password) {
    base::test::TestFuture<
        base::expected<std::string, TouchIdCipher::DecryptError>>
        password;
    cipher_->Decrypt(encrypted_password, password.GetCallback());
    return password.Take();
  }

 protected:
  base::test::TaskEnvironment task_environment_;
  const std::unique_ptr<TouchIdCipher> cipher_ =
      TouchIdCipher::CreateWithoutPromptForTesting();
};

TEST_F(TouchIdCipherTest, MacWouldAskForFingerprint) {
  if (!cipher_->IsAvailable()) {
    GTEST_SKIP() << "This Mac knows no fingerprint";
  }
  base::test::TestFuture<std::optional<base::DictValue>> encrypted_password;
  cipher_->Encrypt("password", encrypted_password.GetCallback());
  ASSERT_TRUE(encrypted_password.Get());

  EXPECT_THAT(Decrypt(*encrypted_password.Get()),
              ErrorIs(TouchIdCipher::DecryptError::kCancelled));
}

TEST_F(TouchIdCipherTest, UnreadablePasswordIsLost) {
  EXPECT_THAT(Decrypt(base::DictValue()),
              ErrorIs(TouchIdCipher::DecryptError::kFailed));
}

}  // namespace brave_wallet
