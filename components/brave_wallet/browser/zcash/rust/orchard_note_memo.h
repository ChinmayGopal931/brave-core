/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_ZCASH_RUST_ORCHARD_NOTE_MEMO_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_ZCASH_RUST_ORCHARD_NOTE_MEMO_H_

#include <optional>
#include <string>
#include <vector>

#include "base/containers/span.h"
#include "brave/components/brave_wallet/common/zcash_utils.h"

namespace brave_wallet::orchard {

struct OrchardNoteMemo {
  OrchardNullifier nullifier{};
  // Empty if the sender wrote no text.
  std::string text;
};

// Decrypts the memos of the notes in a raw v5, v6 or v7 transaction that belong
// to `fvk`. Returns nullopt if the transaction can't be parsed.
std::optional<std::vector<OrchardNoteMemo>> ReadOrchardNoteMemos(
    base::span<const uint8_t> transaction,
    const OrchardFullViewKey& fvk);

}  // namespace brave_wallet::orchard

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_ZCASH_RUST_ORCHARD_NOTE_MEMO_H_
