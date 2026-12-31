// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import {
  getBlocksBehind,
  getChainTipStatusFromSync,
  getSyncPercent,
  isOutOfSync,
} from './zcash_sync_utils'

const latestScannedBlock = 1000

describe('getBlocksBehind', () => {
  it('counts the blocks after the latest scanned block', () => {
    expect(getBlocksBehind({ latestScannedBlock, chainTip: 1005 })).toBe(5)
    expect(getBlocksBehind({ latestScannedBlock, chainTip: 1000 })).toBe(0)
  })

  it('is zero if the server is behind the account', () => {
    expect(getBlocksBehind({ latestScannedBlock, chainTip: 998 })).toBe(0)
  })

  it('is unknown without a chain tip', () => {
    expect(getBlocksBehind(null)).toBeUndefined()
    expect(getBlocksBehind(undefined)).toBeUndefined()
  })
})

describe('isOutOfSync', () => {
  it('allows a few missing blocks', () => {
    expect(isOutOfSync({ latestScannedBlock, chainTip: 2000 })).toBe(false)
    expect(isOutOfSync({ latestScannedBlock, chainTip: 2001 })).toBe(true)
  })

  it("is true if the chain tip can't be loaded, but not while it loads", () => {
    expect(isOutOfSync(null)).toBe(true)
    expect(isOutOfSync(undefined)).toBe(false)
  })
})

describe('getSyncPercent', () => {
  it('counts the scanned ranges', () => {
    expect(getSyncPercent({ scannedRanges: 0, totalRanges: 3 })).toBe(0)
    expect(getSyncPercent({ scannedRanges: 2, totalRanges: 3 })).toBe(66)
    expect(getSyncPercent({ scannedRanges: 3, totalRanges: 3 })).toBe(100)
  })

  it('is zero without ranges', () => {
    expect(getSyncPercent({ scannedRanges: 0, totalRanges: 0 })).toBe(0)
  })
})

describe('getChainTipStatusFromSync', () => {
  const sync = { startBlock: 1001, endBlock: 11000 }

  it('adds the scanned ranges to the first block', () => {
    expect(getChainTipStatusFromSync({ ...sync, scannedRanges: 0 })).toEqual({
      latestScannedBlock: 1000,
      chainTip: 11000,
    })
    expect(getChainTipStatusFromSync({ ...sync, scannedRanges: 4 })).toEqual({
      latestScannedBlock: 5096,
      chainTip: 11000,
    })
  })

  it('never goes past the last block', () => {
    expect(getChainTipStatusFromSync({ ...sync, scannedRanges: 10 })).toEqual({
      latestScannedBlock: 11000,
      chainTip: 11000,
    })
  })
})
