// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { createMemoryHistory } from 'history'
import { Router } from 'react-router'
import { render, screen } from '@testing-library/react'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// hooks
import {
  useWalletTorStatus, //
} from '$wallet/common/hooks/use_wallet_tor_status'

// utils
import { openWalletSettings } from '$wallet/utils/routes-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// components
import { TorStatus } from './tor_status'

jest.mock('$wallet/common/hooks/use_wallet_tor_status')
jest.mock('$wallet/utils/routes-utils', () => ({
  ...jest.requireActual('$wallet/utils/routes-utils'),
  openWalletSettings: jest.fn(),
}))

const { WalletTorStatus } = BraveWallet

const renderTorStatus = (
  torStatus?: BraveWallet.WalletTorStatus,
  { isLockdownModeOn = false, isWalletLocked = false } = {},
) => {
  jest
    .mocked(useWalletTorStatus)
    .mockReturnValue({ torStatus, isLockdownModeOn })
  const history = createMemoryHistory()
  const { container } = render(
    <Router history={history}>
      <TorStatus />
    </Router>,
    renderComponentOptionsWithMockStore(
      createMockStore({ walletStateOverride: { isWalletLocked } }, {}),
    ),
  )
  return { container, history }
}

describe('TorStatus', () => {
  it.each([undefined, WalletTorStatus.kUnavailable, WalletTorStatus.kOff])(
    'shows nothing with the status %s',
    (torStatus) => {
      const { container } = renderTorStatus(torStatus)
      expect(container).toBeEmptyDOMElement()
    },
  )

  it.each([
    [WalletTorStatus.kBlocked, S.BRAVE_WALLET_PANEL_BLOCKED],
    [WalletTorStatus.kConnecting, S.BRAVE_WALLET_PRIVACY_CONNECTING],
    [WalletTorStatus.kConnected, S.BRAVE_WALLET_PANEL_CONNECTED],
  ])('names the status %s', (torStatus, text) => {
    renderTorStatus(torStatus)
    expect(screen.getByRole('button')).toHaveTextContent(`Tor${text}`)
  })

  it('names lockdown mode', () => {
    renderTorStatus(WalletTorStatus.kConnected, { isLockdownModeOn: true })
    expect(screen.getByRole('button')).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVACY_LOCKDOWN_MODE}${S.BRAVE_WALLET_PANEL_CONNECTED}`,
    )
  })

  it('opens the Privacy page', () => {
    const { history } = renderTorStatus(WalletTorStatus.kConnected)
    screen.getByRole('button').click()
    expect(history.location.pathname).toBe(WalletRoutes.Privacy)
  })

  it('opens the settings while the wallet is locked', () => {
    const { history } = renderTorStatus(WalletTorStatus.kConnected, {
      isWalletLocked: true,
    })
    screen.getByRole('button').click()
    expect(openWalletSettings).toHaveBeenCalled()
    expect(history.location.pathname).toBe('/')
  })
})
