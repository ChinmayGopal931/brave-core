/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/touch_id/touch_id_cipher.h"

#import <Foundation/Foundation.h>
#import <LocalAuthentication/LocalAuthentication.h>
#import <Security/Security.h>

#include <string_view>
#include <utility>

#include "base/apple/bridging.h"
#include "base/apple/foundation_util.h"
#include "base/apple/scoped_cftyperef.h"
#include "base/base64.h"
#include "base/check_is_test.h"
#include "base/functional/bind.h"
#include "base/memory/weak_ptr.h"
#include "base/strings/string_view_util.h"
#include "base/strings/sys_string_conversions.h"
#include "base/task/bind_post_task.h"
#include "base/task/task_traits.h"
#include "base/task/thread_pool.h"
#include "components/grit/brave_components_strings.h"
#include "mojo/public/cpp/bindings/callback_helpers.h"
#include "ui/base/l10n/l10n_util_mac.h"

namespace brave_wallet {

using base::apple::CFToNSOwnershipCast;
using base::apple::CFToNSPtrCast;
using base::apple::NSToCFPtrCast;
using base::apple::ScopedCFTypeRef;

namespace {

constexpr char kKey[] = "key";
constexpr char kPassword[] = "password";

// `kSecAttrTokenOID`, which isn't in Apple's public headers. It holds the
// private key in a form that only the Secure Enclave of this Mac can read. The
// preferences keep it, because the keychain only takes such keys from apps that
// are signed with an access group.
NSString* const kTokenKey = @"toid";

SecKeyAlgorithm GetAlgorithm() {
  return kSecKeyAlgorithmECIESEncryptionCofactorVariableIVX963SHA256AESGCM;
}

ScopedCFTypeRef<SecAccessControlRef> CreateAccessControl() {
  // Adding or removing a fingerprint makes the key useless.
  return ScopedCFTypeRef<SecAccessControlRef>(SecAccessControlCreateWithFlags(
      kCFAllocatorDefault, kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
      kSecAccessControlPrivateKeyUsage | kSecAccessControlBiometryCurrentSet,
      nullptr));
}

std::optional<base::DictValue> EncryptPassword(const std::string& password) {
  const auto access_control = CreateAccessControl();
  if (!access_control) {
    return std::nullopt;
  }

  NSDictionary* params = @{
    CFToNSPtrCast(kSecAttrKeyType) :
        CFToNSPtrCast(kSecAttrKeyTypeECSECPrimeRandom),
    CFToNSPtrCast(kSecAttrKeySizeInBits) : @256,
    CFToNSPtrCast(kSecAttrTokenID) :
        CFToNSPtrCast(kSecAttrTokenIDSecureEnclave),
    CFToNSPtrCast(kSecPrivateKeyAttrs) : @{
      CFToNSPtrCast(kSecAttrIsPermanent) : @NO,
      CFToNSPtrCast(kSecAttrAccessControl) : (__bridge id)access_control.get(),
    },
  };
  ScopedCFTypeRef<SecKeyRef> private_key(
      SecKeyCreateRandomKey(NSToCFPtrCast(params), nullptr));
  if (!private_key) {
    return std::nullopt;
  }

  ScopedCFTypeRef<SecKeyRef> public_key(SecKeyCopyPublicKey(private_key.get()));
  NSData* key = base::apple::ObjCCast<NSData>(
      CFToNSOwnershipCast(SecKeyCopyAttributes(private_key.get()))[kTokenKey]);
  if (!public_key || !key) {
    return std::nullopt;
  }

  NSData* encrypted_password = CFToNSOwnershipCast(SecKeyCreateEncryptedData(
      public_key.get(), GetAlgorithm(),
      NSToCFPtrCast([NSData dataWithBytes:password.data()
                                   length:password.size()]),
      nullptr));
  if (!encrypted_password) {
    return std::nullopt;
  }

  return base::DictValue()
      .Set(kKey, base::Base64Encode(base::apple::NSDataToSpan(key)))
      .Set(kPassword,
           base::Base64Encode(base::apple::NSDataToSpan(encrypted_password)));
}

// `prompt` is one in which the user's fingerprint was recognized.
base::expected<std::string, TouchIdCipher::DecryptError>
DecryptPassword(NSData* key, NSData* encrypted_password, LAContext* prompt) {
  NSDictionary* attributes = @{
    CFToNSPtrCast(kSecAttrKeyType) :
        CFToNSPtrCast(kSecAttrKeyTypeECSECPrimeRandom),
    CFToNSPtrCast(kSecAttrKeyClass) : CFToNSPtrCast(kSecAttrKeyClassPrivate),
    CFToNSPtrCast(kSecAttrKeySizeInBits) : @256,
    CFToNSPtrCast(kSecAttrTokenID) :
        CFToNSPtrCast(kSecAttrTokenIDSecureEnclave),
    CFToNSPtrCast(kSecUseAuthenticationContext) : prompt,
    kTokenKey : key,
  };
  ScopedCFTypeRef<SecKeyRef> private_key(SecKeyCreateWithData(
      NSToCFPtrCast([NSData data]), NSToCFPtrCast(attributes), nullptr));
  if (!private_key) {
    return base::unexpected(TouchIdCipher::DecryptError::kFailed);
  }

  NSData* password = CFToNSOwnershipCast(
      SecKeyCreateDecryptedData(private_key.get(), GetAlgorithm(),
                                NSToCFPtrCast(encrypted_password), nullptr));
  if (!password) {
    return base::unexpected(TouchIdCipher::DecryptError::kFailed);
  }
  return std::string(base::as_string_view(base::apple::NSDataToSpan(password)));
}

TouchIdCipher::DecryptError GetDecryptError(NSError* error) {
  switch (error.code) {
    case LAErrorAuthenticationFailed:
    case LAErrorUserCancel:
    case LAErrorUserFallback:
    case LAErrorSystemCancel:
    case LAErrorBiometryLockout:
    case LAErrorNotInteractive:
      return TouchIdCipher::DecryptError::kCancelled;
    default:
      return TouchIdCipher::DecryptError::kFailed;
  }
}

NSData* GetData(const base::DictValue& dict, std::string_view name) {
  const auto value = dict.FindStr(name);
  return value ? [[NSData alloc]
                     initWithBase64EncodedString:base::SysUTF8ToNSString(*value)
                                         options:0]
               : nil;
}

class SecureEnclaveCipher : public TouchIdCipher {
 public:
  explicit SecureEnclaveCipher(bool can_open_prompt)
      : can_open_prompt_(can_open_prompt) {}
  ~SecureEnclaveCipher() override { ClosePrompt(); }

  // TouchIdCipher:
  bool IsAvailable() override {
    return [[[LAContext alloc] init]
        canEvaluatePolicy:LAPolicyDeviceOwnerAuthenticationWithBiometrics
                    error:nil];
  }

  void Encrypt(const std::string& password, EncryptCallback callback) override {
    base::ThreadPool::PostTaskAndReplyWithResult(
        FROM_HERE,
        {base::MayBlock(), base::TaskPriority::USER_VISIBLE,
         base::TaskShutdownBehavior::SKIP_ON_SHUTDOWN},
        base::BindOnce(&EncryptPassword, password), std::move(callback));
  }

  void Decrypt(const base::DictValue& encrypted_password,
               DecryptCallback callback) override {
    ClosePrompt();

    NSData* key = GetData(encrypted_password, kKey);
    NSData* password = GetData(encrypted_password, kPassword);
    const auto access_control = CreateAccessControl();
    if (!key || !password || !access_control) {
      std::move(callback).Run(base::unexpected(DecryptError::kFailed));
      return;
    }

    // The reply comes on another thread.
    __block auto on_reply = base::BindPostTaskToCurrentDefault(base::BindOnce(
        &SecureEnclaveCipher::OnReply, weak_ptr_factory_.GetWeakPtr(),
        mojo::WrapCallbackWithDefaultInvokeIfNotRun(
            std::move(callback), base::unexpected(DecryptError::kCancelled))));
    LAContext* prompt = [[LAContext alloc] init];
    prompt.localizedCancelTitle =
        l10n_util::GetNSString(IDS_BRAVE_WALLET_USE_PASSWORD);
    prompt.interactionNotAllowed = !can_open_prompt_;
    prompt_ = prompt;
    // ECIES uses the key for a key exchange. macOS opens no prompt for
    // `LAAccessControlOperationUseKeyDecrypt`, which the key doesn't support.
    [prompt
        evaluateAccessControl:access_control.get()
                    operation:LAAccessControlOperationUseKeyKeyExchange
              localizedReason:l10n_util::GetNSString(
                                  IDS_BRAVE_WALLET_TOUCH_ID_REASON)
                        reply:^(BOOL success, NSError* error) {
                          std::move(on_reply).Run(
                              success
                                  ? DecryptPassword(key, password, prompt)
                                  : base::unexpected(GetDecryptError(error)));
                        }];
  }

 private:
  void OnReply(DecryptCallback callback,
               base::expected<std::string, DecryptError> password) {
    prompt_ = nil;
    std::move(callback).Run(std::move(password));
  }

  void ClosePrompt() {
    weak_ptr_factory_.InvalidateWeakPtrs();
    [prompt_ invalidate];
    prompt_ = nil;
  }

  const bool can_open_prompt_;
  LAContext* __strong prompt_;
  // A closed prompt still answers, maybe when the next one is already open.
  base::WeakPtrFactory<SecureEnclaveCipher> weak_ptr_factory_{this};
};

}  // namespace

// static
std::unique_ptr<TouchIdCipher> TouchIdCipher::Create() {
  return std::make_unique<SecureEnclaveCipher>(/*can_open_prompt=*/true);
}

// static
std::unique_ptr<TouchIdCipher> TouchIdCipher::CreateWithoutPromptForTesting() {
  CHECK_IS_TEST();
  return std::make_unique<SecureEnclaveCipher>(/*can_open_prompt=*/false);
}

}  // namespace brave_wallet
