// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { Router } from 'react-router'
import { createMemoryHistory } from 'history'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { showAlert } from '@brave/nala/react/alertCenter'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// utils
import { getAPIProxy } from '../../../common/async/bridge'
import { clickButton, clickCheckbox } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// components
import { UnlockWallet } from './unlock_wallet'

const { WalletTouchIdResult } = BraveWallet

const PASSWORD = 'correct password'

const mockTouchId = {
  isAvailable: true,
  isEnabled: false,
  enable: jest.fn(),
  disable: jest.fn(),
  unlock: jest.fn(),
}

jest.mock('$wallet/common/hooks/use_touch_id', () => ({
  useTouchId: () => mockTouchId,
}))

jest.mock('@brave/nala/react/alertCenter', () => ({ showAlert: jest.fn() }))

const renderLockScreen = async ({
  isTouchIdAvailable = true,
  isTouchIdEnabled = false,
  isOpenedByWebsite = false,
  msSincePageOpened = 0,
}) => {
  mockTouchId.isAvailable = isTouchIdAvailable
  mockTouchId.isEnabled = isTouchIdEnabled
  jest.spyOn(performance, 'now').mockReturnValue(msSincePageOpened)
  const store = createMockStore({})
  const history = createMemoryHistory()
  const { keyringService } = getAPIProxy()
  keyringService.unlock = async (password) => ({
    success: password === PASSWORD,
  })
  keyringService.hasPendingUnlockRequest = async () => ({
    pending: isOpenedByWebsite,
  })
  await act(async () =>
    render(
      <Router history={history}>
        <UnlockWallet />
      </Router>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return history
}

const unlockWithPassword = async (password: string) => {
  fireEvent.change(
    screen.getByPlaceholderText(S.BRAVE_WALLET_ENTER_YOUR_PASSWORD),
    { target: { value: password } },
  )
  await clickButton(S.BRAVE_WALLET_LOCK_SCREEN_BUTTON)
}

describe('UnlockWallet', () => {
  beforeEach(() => jest.clearAllMocks())

  afterEach(() => jest.restoreAllMocks())

  it('turns on Touch ID only if the user wants it', async () => {
    mockTouchId.enable.mockResolvedValue(true)
    await renderLockScreen({})
    await unlockWithPassword(PASSWORD)
    expect(mockTouchId.enable).not.toHaveBeenCalled()

    await clickCheckbox(S.BRAVE_WALLET_USE_TOUCH_ID_NEXT_TIME)
    await unlockWithPassword(PASSWORD)
    expect(mockTouchId.enable).toHaveBeenCalledWith(PASSWORD)
    expect(showAlert).not.toHaveBeenCalled()
  })

  it('does not turn on Touch ID with a wrong password', async () => {
    await renderLockScreen({})
    await clickCheckbox(S.BRAVE_WALLET_USE_TOUCH_ID_NEXT_TIME)
    await unlockWithPassword('wrong password')
    expect(screen.getByText(S.BRAVE_WALLET_LOCK_SCREEN_ERROR)).toBeVisible()
    expect(mockTouchId.enable).not.toHaveBeenCalled()
  })

  it('opens the wallet before Touch ID is turned on', async () => {
    mockTouchId.enable.mockReturnValue(new Promise(() => {}))
    const history = await renderLockScreen({})
    await clickCheckbox(S.BRAVE_WALLET_USE_TOUCH_ID_NEXT_TIME)
    await unlockWithPassword(PASSWORD)
    expect(mockTouchId.enable).toHaveBeenCalledWith(PASSWORD)
    expect(history.location.pathname).toBe(WalletRoutes.PortfolioAssets)
  })

  it('says if Touch ID could not be turned on', async () => {
    mockTouchId.enable.mockResolvedValue(false)
    await renderLockScreen({})
    await clickCheckbox(S.BRAVE_WALLET_USE_TOUCH_ID_NEXT_TIME)
    await unlockWithPassword(PASSWORD)
    expect(showAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        content: S.BRAVE_WALLET_TOUCH_ID_NOT_TURNED_ON,
      }),
    )
  })

  it.each([
    [WalletRoutes.PortfolioAssets, null],
    [WalletRoutes.Swap, WalletRoutes.Swap],
  ])('opens %s after Touch ID', async (route, savedRoute) => {
    jest.spyOn(Storage.prototype, 'getItem').mockReturnValue(savedRoute)
    mockTouchId.unlock.mockResolvedValue(WalletTouchIdResult.kUnlocked)
    const history = await renderLockScreen({ isTouchIdEnabled: true })
    expect(history.location.pathname).toBe(route)
  })

  it('stays locked without a warning if the user cancels Touch ID', async () => {
    mockTouchId.unlock.mockResolvedValue(WalletTouchIdResult.kCancelled)
    const history = await renderLockScreen({ isTouchIdEnabled: true })
    expect(history.location.pathname).toBe('/')
    expect(screen.queryByText(S.BRAVE_WALLET_TOUCH_ID_FAILED)).toBeNull()

    await unlockWithPassword(PASSWORD)
    expect(mockTouchId.enable).not.toHaveBeenCalled()
  })

  it.each([
    [{ isTouchIdAvailable: false }, []],
    [{}, [S.BRAVE_WALLET_USE_TOUCH_ID_NEXT_TIME]],
    [
      { isTouchIdEnabled: true, msSincePageOpened: 60000 },
      [S.BRAVE_WALLET_UNLOCK_WITH_TOUCH_ID, S.BRAVE_WALLET_TURN_OFF_TOUCH_ID],
    ],
  ])('shows the controls for %j', async (touchId, controls) => {
    await renderLockScreen(touchId)
    expect(mockTouchId.unlock).not.toHaveBeenCalled()
    expect(
      [
        S.BRAVE_WALLET_USE_TOUCH_ID_NEXT_TIME,
        S.BRAVE_WALLET_UNLOCK_WITH_TOUCH_ID,
        S.BRAVE_WALLET_TURN_OFF_TOUCH_ID,
      ].filter((text) => screen.queryByText(text)),
    ).toEqual(controls)
  })

  it('asks for the fingerprint only on a page that was just opened', async () => {
    mockTouchId.unlock.mockResolvedValue(WalletTouchIdResult.kCancelled)
    await renderLockScreen({ isTouchIdEnabled: true, msSincePageOpened: 60000 })
    expect(mockTouchId.unlock).not.toHaveBeenCalled()

    await renderLockScreen({ isTouchIdEnabled: true })
    expect(mockTouchId.unlock).toHaveBeenCalledTimes(1)
  })

  it('waits for a click if a website opened the wallet', async () => {
    mockTouchId.unlock.mockResolvedValue(WalletTouchIdResult.kUnlocked)
    const history = await renderLockScreen({
      isTouchIdEnabled: true,
      isOpenedByWebsite: true,
    })
    expect(mockTouchId.unlock).not.toHaveBeenCalled()

    await clickButton(S.BRAVE_WALLET_UNLOCK_WITH_TOUCH_ID)
    expect(history.location.pathname).toBe(WalletRoutes.PortfolioAssets)
  })

  it('offers to set up Touch ID again after it stopped working', async () => {
    mockTouchId.unlock.mockImplementation(async () => {
      mockTouchId.isEnabled = false
      return WalletTouchIdResult.kFailed
    })
    await renderLockScreen({ isTouchIdEnabled: true })
    expect(screen.getByText(S.BRAVE_WALLET_TOUCH_ID_FAILED)).toBeVisible()

    mockTouchId.enable.mockResolvedValue(true)
    await unlockWithPassword(PASSWORD)
    expect(mockTouchId.enable).toHaveBeenCalledWith(PASSWORD)
  })
})
