// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import { useWalletTorStatus } from './use_wallet_tor_status'

const { WalletTorStatus } = BraveWallet

const mockGetTorStatus = jest.fn()
const mockClose = jest.fn()
const mockGetBoolean = jest.fn()
let mockObserver: BraveWallet.WalletPrivacyObserverInterface

jest.mock('$web-common/loadTimeData', () => ({
  loadTimeData: {
    getBoolean: (key: string) => mockGetBoolean(key),
    getString: () => 'chrome-untrusted://nft-display/',
  },
}))

jest.mock('$wallet/constants/types', () => {
  const actual = jest.requireActual('$wallet/constants/types')
  class FakeWalletPrivacyObserverReceiver {
    constructor(impl: BraveWallet.WalletPrivacyObserverInterface) {
      mockObserver = impl
    }
    $ = { bindNewPipeAndPassRemote: () => ({}), close: mockClose }
  }
  return {
    ...actual,
    BraveWallet: {
      ...actual.BraveWallet,
      WalletPrivacyHandler: {
        getRemote: () => ({
          addObserver: () => {},
          getTorStatus: mockGetTorStatus,
        }),
      },
      WalletPrivacyObserverReceiver: FakeWalletPrivacyObserverReceiver,
    },
  }
})

describe('useWalletTorStatus', () => {
  it('starts with the present status and follows its changes', async () => {
    mockGetTorStatus.mockResolvedValue({
      status: WalletTorStatus.kOff,
      isLockdownModeOn: false,
    })
    const { result, unmount } = renderHook(() => useWalletTorStatus())
    expect(result.current).toEqual({ isLockdownModeOn: false })
    await waitFor(() =>
      expect(result.current).toEqual({
        torStatus: WalletTorStatus.kOff,
        isLockdownModeOn: false,
      }),
    )

    act(() =>
      mockObserver.onTorStatusChanged(WalletTorStatus.kConnecting, true),
    )
    expect(result.current).toEqual({
      torStatus: WalletTorStatus.kConnecting,
      isLockdownModeOn: true,
    })

    unmount()
    expect(mockClose).toHaveBeenCalledTimes(1)
  })

  it('ignores an answer that is older than a change', async () => {
    let answer: (value: {
      status: BraveWallet.WalletTorStatus
      isLockdownModeOn: boolean
    }) => void
    mockGetTorStatus.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const { result } = renderHook(() => useWalletTorStatus())

    act(() => mockObserver.onTorStatusChanged(WalletTorStatus.kConnected, true))
    await act(async () =>
      answer({ status: WalletTorStatus.kConnecting, isLockdownModeOn: false }),
    )
    expect(result.current).toEqual({
      torStatus: WalletTorStatus.kConnected,
      isLockdownModeOn: true,
    })
  })

  it("doesn't ask on iOS", () => {
    mockGetBoolean.mockImplementation((key) => key === 'isIOS')
    const { result } = renderHook(() => useWalletTorStatus())
    expect(result.current).toEqual({
      torStatus: WalletTorStatus.kUnavailable,
      isLockdownModeOn: false,
    })
    expect(mockGetTorStatus).not.toHaveBeenCalled()
  })
})
