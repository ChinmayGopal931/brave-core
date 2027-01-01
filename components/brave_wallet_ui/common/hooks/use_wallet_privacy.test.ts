// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import type { BraveWallet } from '$wallet/constants/types'

// hooks
import {
  isWalletLockdownModeOn,
  useWalletServerLogs,
} from './use_wallet_privacy'

const mockGetServerLogs = jest.fn()
const mockGetTorStatus = jest.fn()
const mockGetBoolean = jest.fn()

jest.mock('$web-common/loadTimeData', () => ({
  loadTimeData: {
    getBoolean: (key: string) => mockGetBoolean(key),
    getString: () => 'chrome-untrusted://nft-display/',
  },
}))

jest.mock('$wallet/constants/types', () => {
  const actual = jest.requireActual('$wallet/constants/types')
  return {
    ...actual,
    BraveWallet: {
      ...actual.BraveWallet,
      WalletPrivacyHandler: {
        getRemote: () => ({
          getServerLogs: mockGetServerLogs,
          getTorStatus: mockGetTorStatus,
        }),
      },
    },
  }
})

const serverLog: BraveWallet.WalletServerLog = {
  host: 'rpc.example.com',
  usedTor: false,
  requestCount: 1,
  lastRequestTime: { msec: 0 },
  accounts: [],
}

describe('useWalletServerLogs', () => {
  it('finds servers that get requests while the page is open', async () => {
    jest.useFakeTimers()
    mockGetServerLogs.mockResolvedValue({ logs: [] })
    const { result } = await act(async () => renderHook(useWalletServerLogs))
    expect(result.current).toEqual([])

    mockGetServerLogs.mockResolvedValue({ logs: [serverLog] })
    await act(async () => jest.advanceTimersByTime(2000))
    expect(result.current).toEqual([serverLog])
  })
})

describe('isWalletLockdownModeOn', () => {
  it.each([true, false])('asks the browser: %s', async (isLockdownModeOn) => {
    mockGetTorStatus.mockResolvedValue({ isLockdownModeOn })
    expect(await isWalletLockdownModeOn()).toBe(isLockdownModeOn)
  })

  it("doesn't ask on iOS", async () => {
    mockGetBoolean.mockImplementation((key) => key === 'isIOS')
    expect(await isWalletLockdownModeOn()).toBe(false)
    expect(mockGetTorStatus).not.toHaveBeenCalled()
  })
})
