/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/zcash/rust/orchard_note_memo.h"

#include <optional>
#include <string>
#include <vector>

#include "base/containers/span_rust.h"
#include "base/containers/to_vector.h"
#include "base/threading/thread_restrictions.h"
#include "brave/components/brave_wallet/browser/zcash/rust/lib.rs.h"

namespace brave_wallet::orchard {

std::optional<std::vector<OrchardNoteMemo>> ReadOrchardNoteMemos(
    base::span<const uint8_t> transaction,
    const OrchardFullViewKey& fvk) {
  base::AssertLongCPUWorkAllowed();
  auto result =
      read_orchard_note_memos(base::SpanToRustSlice(transaction), fvk);
  if (!result->is_ok()) {
    return std::nullopt;
  }
  auto memos = result->unwrap();
  return base::ToVector(memos->memos(), [](const CxxOrchardNoteMemo& memo) {
    return OrchardNoteMemo{memo.nullifier, std::string(memo.text)};
  });
}

}  // namespace brave_wallet::orchard
