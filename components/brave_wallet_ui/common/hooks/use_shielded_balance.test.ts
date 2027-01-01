// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import { LOCAL_STORAGE_KEYS } from '../constants/local-storage-keys'

// hooks
import { useShieldedBalance } from './use_shielded_balance'

const mockGetBalance = jest.fn()

jest.mock('$wallet/constants/types', () => {
  const actual = jest.requireActual('$wallet/constants/types')
  return {
    ...actual,
    BraveWallet: {
      ...actual.BraveWallet,
      WalletShieldHandler: {
        getRemote: () => ({ getBalance: mockGetBalance }),
      },
    },
  }
})

const emptyBalance: BraveWallet.ShieldedBalance = {
  chainId: BraveWallet.MAINNET_CHAIN_ID,
  totals: { ready: '0', waiting: '0' },
  minimumDeposit: '10000000',
  depositFeeBps: 50,
  notes: [],
}

const answerWith = (balance: BraveWallet.ShieldedBalance | null) =>
  mockGetBalance.mockResolvedValue({ balance })

const passTime = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })

const getFlag = () =>
  window.localStorage.getItem(LOCAL_STORAGE_KEYS.HAS_PRIVATE_BALANCE)

describe('useShieldedBalance', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    window.localStorage.clear()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('keeps the last balance while there is no answer', async () => {
    const balance = {
      ...emptyBalance,
      totals: { ready: '25000000', waiting: '0' },
    }
    answerWith(balance)
    const { result } = renderHook(() => useShieldedBalance(false))
    await passTime(0)
    expect(result.current).toMatchObject({ balance, isUnavailable: false })

    answerWith(null)
    await passTime(20_000)
    expect(result.current).toMatchObject({ balance, isUnavailable: true })
  })

  it('says that the balance is unavailable if the browser is gone', async () => {
    mockGetBalance.mockRejectedValue(new Error())
    const { result } = renderHook(() => useShieldedBalance(false))
    await passTime(0)
    expect(result.current).toMatchObject({ isUnavailable: true })
  })

  it.each(['ready', 'waiting'])(
    'remembers that there is a %s balance until it is empty',
    async (kind) => {
      answerWith({
        ...emptyBalance,
        totals: { ready: '0', waiting: '0', [kind]: '25000000' },
      })
      renderHook(() => useShieldedBalance(false))
      await passTime(0)
      expect(getFlag()).toBe('true')

      answerWith(emptyBalance)
      await passTime(20_000)
      expect(getFlag()).toBeNull()
    },
  )

  it('replaces a spendable balance with recovery notes until approval is known', async () => {
    const balance = {
      ...emptyBalance,
      totals: { ready: '50000000', waiting: '0' },
    }
    answerWith(balance)
    const { result } = renderHook(() => useShieldedBalance(false))
    await passTime(0)
    expect(result.current.balance).toEqual(balance)

    const recovery = {
      ...emptyBalance,
      totals: undefined,
      notes: [
        { value: '50000000', isApproved: false, deposit: 1, depositor: '0x01' },
      ],
    }
    answerWith(recovery)
    await passTime(20_000)
    expect(result.current.balance).toEqual(recovery)
    expect(getFlag()).toBe('true')

    answerWith(balance)
    await passTime(20_000)
    expect(result.current.balance).toEqual(balance)
  })

  it('ignores an old answer that comes after the new one', async () => {
    const oldBalance = {
      ...emptyBalance,
      totals: { ready: '25000000', waiting: '0' },
    }
    let sendOldAnswer = () => {}
    mockGetBalance.mockReturnValueOnce(
      new Promise((resolve) => {
        sendOldAnswer = () => resolve({ balance: oldBalance })
      }),
    )
    const { result } = renderHook(() => useShieldedBalance(false))
    answerWith(emptyBalance)
    act(() => result.current.refresh())
    await passTime(0)
    expect(result.current.balance).toEqual(emptyBalance)

    sendOldAnswer()
    await passTime(0)
    expect(result.current.balance).toEqual(emptyBalance)
  })

  it('waits for a slow sync before scheduling a check for approval', async () => {
    const { promise, resolve } = Promise.withResolvers<{
      balance: BraveWallet.ShieldedBalance
    }>()
    mockGetBalance.mockReturnValueOnce(promise)
    answerWith(emptyBalance)
    renderHook(() => useShieldedBalance(false))
    await passTime(60_000)
    expect(mockGetBalance).toHaveBeenCalledTimes(1)

    await act(async () =>
      resolve({
        balance: { ...emptyBalance, totals: { ready: '0', waiting: '1' } },
      }),
    )
    await passTime(2999)
    expect(mockGetBalance).toHaveBeenCalledTimes(1)
    await passTime(1)
    expect(mockGetBalance).toHaveBeenCalledTimes(2)
    await passTime(3000)
    expect(mockGetBalance).toHaveBeenCalledTimes(2)
  })

  it('checks more often while something is about to change', async () => {
    answerWith(emptyBalance)
    const { rerender, unmount } = renderHook(
      ({ isExpectingChange }) => useShieldedBalance(isExpectingChange),
      { initialProps: { isExpectingChange: false } },
    )
    await passTime(19_000)
    expect(mockGetBalance).toHaveBeenCalledTimes(1)

    rerender({ isExpectingChange: true })
    await passTime(9000)
    expect(mockGetBalance).toHaveBeenCalledTimes(5)

    unmount()
    await passTime(60_000)
    expect(mockGetBalance).toHaveBeenCalledTimes(5)
  })
})
