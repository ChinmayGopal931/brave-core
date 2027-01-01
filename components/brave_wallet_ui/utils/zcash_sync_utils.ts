// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { BraveWallet } from '../constants/types'

// kBatchSize in zcash_scan_blocks_task.cc.
const BLOCKS_PER_RANGE = 1024

const MAX_BLOCKS_BEHIND = 1000

/** Null if the chain tip can't be loaded, undefined until it is. */
type ChainTipStatus = BraveWallet.ZCashChainTipStatus | null | undefined

export const getBlocksBehind = (chainTipStatus: ChainTipStatus) =>
  chainTipStatus
    ? Math.max(chainTipStatus.chainTip - chainTipStatus.latestScannedBlock, 0)
    : undefined

/** Returns whether the user should know that the balance can be old. */
export const isOutOfSync = (chainTipStatus: ChainTipStatus) =>
  chainTipStatus === null
  || (getBlocksBehind(chainTipStatus) ?? 0) > MAX_BLOCKS_BEHIND

export const getSyncPercent = ({
  scannedRanges,
  totalRanges,
}: Pick<BraveWallet.ZCashShieldSyncStatus, 'scannedRanges' | 'totalRanges'>) =>
  totalRanges ? Math.trunc((scannedRanges / totalRanges) * 100) : 0

/** Returns the chain tip status of an account that syncs. */
export const getChainTipStatusFromSync = ({
  startBlock,
  endBlock,
  scannedRanges,
}: Pick<
  BraveWallet.ZCashShieldSyncStatus,
  'startBlock' | 'endBlock' | 'scannedRanges'
>): BraveWallet.ZCashChainTipStatus => ({
  latestScannedBlock: Math.min(
    startBlock - 1 + scannedRanges * BLOCKS_PER_RANGE,
    endBlock,
  ),
  chainTip: endBlock,
})
