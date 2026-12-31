// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'
import { createMemoryHistory } from 'history'
import { Router } from 'react-router-dom'

// types
import { UIState, WalletRoutes } from '$wallet/constants/types'

// utils
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// components
import { WalletSettingsMenu } from './wallet_settings_menu'

// All switches are on in tests, also `isIOS`, which turns this page off.
jest.mock('$wallet/utils/feature_utils', () => ({
  ...jest.requireActual('$wallet/utils/feature_utils'),
  isPrivacyPageAvailable: () => true,
}))

const renderMenu = async (uiStateOverride: Partial<UIState>) => {
  const store = createMockStore({ uiStateOverride })
  const history = createMemoryHistory()
  await act(async () =>
    render(
      <Router history={history}>
        <WalletSettingsMenu>menu</WalletSettingsMenu>
      </Router>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return history
}

describe('WalletSettingsMenu', () => {
  it.each([
    [S.BRAVE_WALLET_TOP_NAV_PRIVATE_BALANCE, WalletRoutes.PrivateBalance],
    [S.BRAVE_WALLET_TOP_NAV_APPROVALS, WalletRoutes.Approvals],
    [S.BRAVE_WALLET_TOP_NAV_PRIVACY, WalletRoutes.Privacy],
  ])('opens %s in the panel', async (name, route) => {
    const history = await renderMenu({ isPanel: true })
    act(() => screen.getByText(name).click())
    expect(history.location.pathname).toBe(route)
  })

  it('has no pages that the navigation bar of the panel has', async () => {
    await renderMenu({ isPanel: true })
    expect(screen.queryByText(S.BRAVE_WALLET_TOP_NAV_ACCOUNTS)).toBeNull()
  })

  it.each([
    ['side panel', { isPanel: true, isSidePanel: true }],
    ['page', {}],
  ])('has no pages in the %s', async (_, uiState) => {
    await renderMenu(uiState)
    expect(screen.getByText(S.BRAVE_WALLET_HELP_CENTER)).toBeInTheDocument()
    expect(screen.queryByText(S.BRAVE_WALLET_TOP_NAV_APPROVALS)).toBeNull()
  })
})
