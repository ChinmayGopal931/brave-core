// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import { useTouchId } from './use_touch_id'

const { WalletTouchIdResult } = BraveWallet

const mockHandler = {
  getStatus: jest.fn(),
  enable: jest.fn(),
  disable: jest.fn(),
  unlock: jest.fn(),
}

let mockIsMac = true
let mockIsIOS = false

jest.mock('$web-common/loadTimeData', () => ({
  loadTimeData: {
    getBoolean: () => mockIsIOS,
    getString: () => 'chrome-untrusted://nft-display/',
  },
}))

jest.mock('chrome://resources/js/platform.js', () => ({
  get isMac() {
    return mockIsMac
  },
}))

jest.mock('$wallet/constants/types', () => {
  const actual = jest.requireActual('$wallet/constants/types')
  return {
    ...actual,
    BraveWallet: {
      ...actual.BraveWallet,
      WalletTouchIdHandler: { getRemote: () => mockHandler },
    },
  }
})

const renderEnabledTouchId = async () => {
  mockHandler.getStatus.mockResolvedValue({
    isAvailable: true,
    isEnabled: true,
  })
  const { result } = renderHook(() => useTouchId())
  await waitFor(() => expect(result.current.isEnabled).toBe(true))
  mockHandler.getStatus.mockClear()
  return result
}

describe('useTouchId', () => {
  afterEach(() => {
    mockIsMac = true
    mockIsIOS = false
  })

  it.each([
    ['another computer', false, false],
    ['an iPad that calls itself a Mac', true, true],
  ])("doesn't ask for the status on %s", async (_, isMac, isIOS) => {
    mockIsMac = isMac
    mockIsIOS = isIOS
    const { result } = await act(async () => renderHook(() => useTouchId()))
    expect(result.current.isAvailable).toBe(false)
    expect(mockHandler.getStatus).not.toHaveBeenCalled()
  })

  it('asks for the status only after Touch ID is turned off', async () => {
    const result = await renderEnabledTouchId()
    mockHandler.disable.mockImplementation(async () => {
      // The browser needs a moment to answer.
      await Promise.resolve()
      mockHandler.getStatus.mockResolvedValue({
        isAvailable: true,
        isEnabled: false,
      })
    })

    await act(() => result.current.disable())
    expect(result.current.isEnabled).toBe(false)
  })

  it('tells if Touch ID could not be turned on', async () => {
    const result = await renderEnabledTouchId()
    mockHandler.enable.mockResolvedValueOnce({ success: true })
    expect(await result.current.enable('password')).toBe(true)

    mockHandler.enable.mockResolvedValueOnce({ success: false })
    expect(await result.current.enable('password')).toBe(false)

    mockHandler.enable.mockRejectedValueOnce(new Error('Disconnected'))
    expect(await result.current.enable('password')).toBe(false)
  })

  it('returns why the wallet is still locked', async () => {
    const result = await renderEnabledTouchId()
    mockHandler.unlock.mockResolvedValue({
      result: WalletTouchIdResult.kFailed,
    })

    await act(async () => {
      expect(await result.current.unlock()).toBe(WalletTouchIdResult.kFailed)
    })
    expect(mockHandler.getStatus).toHaveBeenCalledTimes(1)
  })
})
