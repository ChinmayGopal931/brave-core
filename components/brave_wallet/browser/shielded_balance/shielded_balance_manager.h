/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_BALANCE_MANAGER_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_BALANCE_MANAGER_H_

#include <cstdint>
#include <memory>
#include <optional>
#include <string>
#include <vector>

#include "base/containers/span.h"
#include "base/functional/callback.h"
#include "base/memory/raw_ref.h"
#include "base/memory/weak_ptr.h"
#include "base/threading/sequence_bound.h"
#include "brave/components/brave_wallet/browser/keyring_service_observer_base.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/wallet_shield.mojom.h"
#include "mojo/public/cpp/bindings/pending_receiver.h"
#include "mojo/public/cpp/bindings/receiver.h"

namespace brave_wallet {

class KeyringService;
class ShieldedRequestSender;
class ShieldedSyncTask;

// A private USDC balance in Privacy Pools (https://docs.privacypools.com) for
// one page of the wallet. It has nothing to do with Zcash's shielded pools. Its
// key and all it knows are forgotten when the user's wallet is locked.
class ShieldedBalanceManager : public mojom::WalletShieldHandler,
                               public KeyringServiceObserverBase {
 public:
  using CreateWalletCallback =
      base::RepeatingCallback<base::SequenceBound<ShieldedWallet>(
          base::span<const uint8_t> key)>;

  ShieldedBalanceManager(KeyringService& keyring_service,
                         std::unique_ptr<ShieldedRequestSender> request_sender,
                         CreateWalletCallback create_wallet_callback);

  ShieldedBalanceManager(const ShieldedBalanceManager&) = delete;
  ShieldedBalanceManager& operator=(const ShieldedBalanceManager&) = delete;

  ~ShieldedBalanceManager() override;

  void Bind(mojo::PendingReceiver<mojom::WalletShieldHandler> receiver);

  // mojom::WalletShieldHandler:
  void GetBalance(GetBalanceCallback callback) override;
  void CreateDeposit(const std::string& amount,
                     CreateDepositCallback callback) override;
  void CreateExit(uint32_t deposit, CreateExitCallback callback) override;
  void PreparePayment(const std::string& to,
                      const std::string& amount,
                      PreparePaymentCallback callback) override;
  void SendPayment(SendPaymentCallback callback) override;

 private:
  using SyncCallback = base::OnceCallback<void(bool success)>;

  // A payment that is being prepared.
  struct PendingPayment {
    std::string to;
    std::string amount;
    // Runs with null if it is dropped.
    PreparePaymentCallback callback;
  };

  // KeyringServiceObserverBase:
  void WalletRestored() override;
  void WalletReset() override;
  void Locked() override;

  // Returns false if the user's wallet is locked or the private balance is off.
  bool EnsureWallet();
  // Forgets the key, the balance and the payment. Calls that are still open
  // fail.
  void Reset();

  // Calls that come while a sync runs share its result.
  void Sync(SyncCallback callback);
  void OnSynced(bool success);

  void OnSyncedForBalance(GetBalanceCallback callback, bool success);
  void OnSyncedForDeposit(const std::string& amount,
                          CreateDepositCallback callback,
                          bool success);

  void OnSyncedForExit(uint32_t deposit,
                       CreateExitCallback callback,
                       bool success);

  void OnSyncedForPayment(bool success);
  void OnQuoteRequest(std::optional<ShieldedRequest> request);
  void OnQuote(std::optional<std::string> quote);
  void OnPaymentPrepared(std::optional<PreparedShieldedPayment> prepared);
  // Forgets the payment, whether it is still being prepared or ready.
  void DropPayment();

  const raw_ref<KeyringService> keyring_service_;
  const std::unique_ptr<ShieldedRequestSender> request_sender_;
  const CreateWalletCallback create_wallet_callback_;

  base::SequenceBound<ShieldedWallet> wallet_;
  std::unique_ptr<ShieldedSyncTask> sync_task_;
  std::vector<SyncCallback> sync_callbacks_;

  std::optional<PendingPayment> pending_payment_;
  // Sends the payment that was prepared last.
  std::optional<ShieldedRequest> payment_request_;

  mojo::Receiver<mojom::KeyringServiceObserver> keyring_observer_receiver_{
      this};
  mojo::Receiver<mojom::WalletShieldHandler> receiver_{this};

  // Only for `pending_payment_`.
  base::WeakPtrFactory<ShieldedBalanceManager> payment_weak_ptr_factory_{this};
  base::WeakPtrFactory<ShieldedBalanceManager> weak_ptr_factory_{this};
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_BALANCE_MANAGER_H_
