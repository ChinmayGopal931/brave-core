/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/touch_id/wallet_touch_id_handler.h"

#include <memory>
#include <optional>
#include <string>
#include <utility>

#include "base/functional/bind.h"
#include "base/functional/callback.h"
#include "base/memory/raw_ref.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "base/types/expected.h"
#include "base/values.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/browser/test_utils.h"
#include "brave/components/brave_wallet/browser/touch_id/touch_id_cipher.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/wallet_touch_id.mojom.h"
#include "components/prefs/testing_pref_service.h"
#include "components/sync_preferences/testing_pref_service_syncable.h"
#include "mojo/public/cpp/bindings/remote.h"
#include "testing/gtest/include/gtest/gtest.h"

namespace brave_wallet {

namespace {

constexpr char kNewPassword[] = "new password";

// What the Mac and the user do. All tests start with a finger that is known.
struct FakeTouchId {
  bool is_available = true;
  bool can_encrypt = true;
  std::optional<TouchIdCipher::DecryptError> decrypt_error;
  base::OnceClosure on_encrypt;
  int prompt_count = 0;
};

class FakeTouchIdCipher : public TouchIdCipher {
 public:
  explicit FakeTouchIdCipher(FakeTouchId& touch_id) : touch_id_(touch_id) {}

  // TouchIdCipher:
  bool IsAvailable() override { return touch_id_->is_available; }

  void Encrypt(const std::string& password, EncryptCallback callback) override {
    if (touch_id_->on_encrypt) {
      std::move(touch_id_->on_encrypt).Run();
    }
    std::move(callback).Run(
        touch_id_->can_encrypt
            ? std::optional(base::DictValue().Set("text", password))
            : std::nullopt);
  }

  void Decrypt(const base::DictValue& encrypted_password,
               DecryptCallback callback) override {
    touch_id_->prompt_count++;
    if (touch_id_->decrypt_error) {
      std::move(callback).Run(base::unexpected(*touch_id_->decrypt_error));
      return;
    }
    std::move(callback).Run(std::string(*encrypted_password.FindStr("text")));
  }

 private:
  const raw_ref<FakeTouchId> touch_id_;
};

}  // namespace

class WalletTouchIdHandlerTest : public testing::Test {
 public:
  void SetUp() override {
    RegisterProfilePrefs(prefs_.registry());
    RegisterProfilePrefsForMigration(prefs_.registry());
    RegisterLocalStatePrefs(local_state_.registry());
    keyring_service_ = std::make_unique<KeyringService>(
        /*json_rpc_service=*/nullptr, &prefs_, &local_state_);
    AccountUtils(keyring_service_.get())
        .CreateWallet(kMnemonicDivideCruise, kTestWalletPassword);
    handler_ = CreateHandler(prefs_);
  }

  sync_preferences::TestingPrefServiceSyncable& prefs() { return prefs_; }
  KeyringService& keyring_service() { return *keyring_service_; }
  WalletTouchIdHandler& handler() { return *handler_; }
  FakeTouchId& touch_id() { return touch_id_; }

  std::unique_ptr<WalletTouchIdHandler> CreateHandler(PrefService& prefs) {
    return std::make_unique<WalletTouchIdHandler>(
        mojo::Remote<mojom::WalletTouchIdHandler>()
            .BindNewPipeAndPassReceiver(),
        *keyring_service_, prefs,
        std::make_unique<FakeTouchIdCipher>(touch_id_));
  }

  static bool IsEnabled(WalletTouchIdHandler& handler) {
    base::test::TestFuture<bool, bool> status;
    handler.GetStatus(status.GetCallback());
    return status.Get<1>();
  }
  bool IsEnabled() { return IsEnabled(*handler_); }

  bool Enable(const std::string& password) {
    base::test::TestFuture<bool> success;
    handler_->Enable(password, success.GetCallback());
    return success.Get();
  }

  static void Disable(WalletTouchIdHandler& handler) {
    base::test::TestFuture<void> done;
    handler.Disable(done.GetCallback());
    EXPECT_TRUE(done.Wait());
  }

  mojom::WalletTouchIdResult Unlock() {
    base::test::TestFuture<mojom::WalletTouchIdResult> result;
    handler_->Unlock(result.GetCallback());
    return result.Get();
  }

 private:
  base::test::TaskEnvironment task_environment_;
  sync_preferences::TestingPrefServiceSyncable prefs_;
  TestingPrefServiceSimple local_state_;
  std::unique_ptr<KeyringService> keyring_service_;
  FakeTouchId touch_id_;
  std::unique_ptr<WalletTouchIdHandler> handler_;
};

TEST_F(WalletTouchIdHandlerTest, FingerprintUnlocksWallet) {
  EXPECT_FALSE(IsEnabled());
  EXPECT_TRUE(Enable(kTestWalletPassword));
  EXPECT_TRUE(IsEnabled());

  keyring_service().Lock();
  EXPECT_EQ(Unlock(), mojom::WalletTouchIdResult::kUnlocked);
  EXPECT_FALSE(keyring_service().IsLockedSync());
}

TEST_F(WalletTouchIdHandlerTest, IsOffWhileMacHasNoFingerprint) {
  EXPECT_TRUE(Enable(kTestWalletPassword));
  touch_id().is_available = false;
  EXPECT_FALSE(IsEnabled());
}

TEST_F(WalletTouchIdHandlerTest, WrongPasswordIsNotStored) {
  EXPECT_FALSE(Enable("wrong password"));
  EXPECT_FALSE(IsEnabled());
}

TEST_F(WalletTouchIdHandlerTest, StaysOffIfPasswordCannotBeEncrypted) {
  touch_id().can_encrypt = false;
  EXPECT_FALSE(Enable(kTestWalletPassword));
  EXPECT_FALSE(IsEnabled());
}

TEST_F(WalletTouchIdHandlerTest, StaysOnAfterPromptIsCancelled) {
  EXPECT_TRUE(Enable(kTestWalletPassword));
  keyring_service().Lock();

  touch_id().decrypt_error = TouchIdCipher::DecryptError::kCancelled;
  EXPECT_EQ(Unlock(), mojom::WalletTouchIdResult::kCancelled);
  EXPECT_TRUE(keyring_service().IsLockedSync());
  EXPECT_TRUE(IsEnabled());
}

TEST_F(WalletTouchIdHandlerTest, TurnsOffAfterFingerprintsChange) {
  EXPECT_TRUE(Enable(kTestWalletPassword));
  keyring_service().Lock();

  touch_id().decrypt_error = TouchIdCipher::DecryptError::kFailed;
  EXPECT_EQ(Unlock(), mojom::WalletTouchIdResult::kFailed);
  EXPECT_TRUE(keyring_service().IsLockedSync());
  EXPECT_FALSE(IsEnabled());
}

TEST_F(WalletTouchIdHandlerTest, OldPasswordDoesNotUnlockRecoveredWallet) {
  EXPECT_TRUE(Enable(kTestWalletPassword));
  keyring_service().Lock();
  base::test::TestFuture<mojom::RecoverWalletResult> result;
  keyring_service().RecoverWallet(kMnemonicDivideCruise, kNewPassword,
                                  /*is_legacy_eth_seed_format=*/false,
                                  /*allow_imported_account_removal=*/false,
                                  result.GetCallback());
  ASSERT_EQ(result.Get(), mojom::RecoverWalletResult::kSuccess);
  keyring_service().Lock();

  EXPECT_EQ(Unlock(), mojom::WalletTouchIdResult::kFailed);
  EXPECT_TRUE(keyring_service().IsLockedSync());
  EXPECT_FALSE(IsEnabled());
}

TEST_F(WalletTouchIdHandlerTest, WalletResetForgetsPassword) {
  EXPECT_TRUE(Enable(kTestWalletPassword));
  keyring_service().Reset();
  EXPECT_FALSE(IsEnabled());
}

TEST_F(WalletTouchIdHandlerTest, WalletResetWhilePasswordIsEncrypted) {
  touch_id().on_encrypt = base::BindOnce(&KeyringService::Reset,
                                         base::Unretained(&keyring_service()),
                                         /*notify_observer=*/true);
  EXPECT_FALSE(Enable(kTestWalletPassword));
  EXPECT_FALSE(IsEnabled());
}

TEST_F(WalletTouchIdHandlerTest, DoesNotAskForFingerprintAfterTurnedOff) {
  EXPECT_TRUE(Enable(kTestWalletPassword));
  Disable(handler());
  EXPECT_FALSE(IsEnabled());

  EXPECT_EQ(Unlock(), mojom::WalletTouchIdResult::kFailed);
  EXPECT_EQ(touch_id().prompt_count, 0);
}

TEST_F(WalletTouchIdHandlerTest, PrivateWindowOnlyTurnsItselfOff) {
  EXPECT_TRUE(Enable(kTestWalletPassword));
  const auto private_prefs = prefs().CreateIncognitoPrefService(
      /*incognito_extension_pref_store=*/nullptr,
      /*persistent_pref_names=*/{});
  const auto private_handler = CreateHandler(*private_prefs);
  EXPECT_TRUE(IsEnabled(*private_handler));

  Disable(*private_handler);
  EXPECT_FALSE(IsEnabled(*private_handler));
  EXPECT_TRUE(IsEnabled());
}

}  // namespace brave_wallet
