/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_ZCASH_ZCASH_PRIVATE_STATUS_CLIENT_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_ZCASH_ZCASH_PRIVATE_STATUS_CLIENT_H_

#include <cstdint>
#include <memory>
#include <string>

#include "base/functional/callback.h"
#include "base/memory/raw_ref.h"
#include "base/memory/scoped_refptr.h"
#include "base/threading/sequence_bound.h"
#include "base/types/expected.h"
#include "brave/components/brave_wallet/browser/zcash/zcash_pir_library.h"
#include "third_party/abseil-cpp/absl/container/flat_hash_set.h"

namespace network {
class SharedURLLoaderFactory;
}  // namespace network

namespace brave_wallet {

class ZCashPrivateStatusTask;
class ZCashRpc;

// Finds out if a transaction is mined, without telling any server which one
// (private information retrieval, PIR). Only for Zcash's main network.
class ZCashPrivateStatusClient {
 public:
  struct Status {
    // The block with the transaction, or 0 if there is none yet.
    uint32_t mined_height = 0;
    // The last block that the server has searched.
    uint32_t searched_height = 0;
  };
  using StatusCallback =
      base::OnceCallback<void(base::expected<Status, std::string>)>;
  using CreateLookupCallback = base::RepeatingCallback<base::SequenceBound<
      ZCashPirLookup>(const std::string& txid, uint32_t earliest_height)>;

  ZCashPrivateStatusClient(
      ZCashRpc& zcash_rpc,
      scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory,
      CreateLookupCallback create_lookup_callback);

  ZCashPrivateStatusClient(const ZCashPrivateStatusClient&) = delete;
  ZCashPrivateStatusClient& operator=(const ZCashPrivateStatusClient&) = delete;

  virtual ~ZCashPrivateStatusClient();

  // Returns the client for the library of --wallet-zcash-pir-library-dir, or
  // null without that switch.
  static std::unique_ptr<ZCashPrivateStatusClient> MaybeCreate(
      ZCashRpc& zcash_rpc,
      scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory);

  // Whether the server still knows all blocks from `earliest_height`. It
  // decides nothing itself, so it can't make the wallet ask in public instead.
  static bool IsCovered(uint32_t earliest_height, uint32_t chain_tip);

  // `callback` gets an error if the server or its chain can't be trusted right
  // now. That says nothing about the transaction.
  virtual void GetStatus(const std::string& txid,
                         uint32_t earliest_height,
                         StatusCallback callback);

 private:
  void OnTaskDone(ZCashPrivateStatusTask* task,
                  StatusCallback callback,
                  base::expected<Status, std::string> status);

  const raw_ref<ZCashRpc> zcash_rpc_;
  const scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory_;
  const CreateLookupCallback create_lookup_callback_;
  absl::flat_hash_set<std::unique_ptr<ZCashPrivateStatusTask>> tasks_;
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_ZCASH_ZCASH_PRIVATE_STATUS_CLIENT_H_
