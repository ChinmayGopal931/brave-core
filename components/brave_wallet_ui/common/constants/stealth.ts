// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../../constants/types'

/** The first block with stealth payments, on each network that has them. */
export const STEALTH_ANNOUNCER_BLOCKS: Partial<Record<string, number>> = {
  [BraveWallet.MAINNET_CHAIN_ID]: BraveWallet.MAINNET_STEALTH_ANNOUNCER_BLOCK,
  [BraveWallet.SEPOLIA_CHAIN_ID]: BraveWallet.SEPOLIA_STEALTH_ANNOUNCER_BLOCK,
}
