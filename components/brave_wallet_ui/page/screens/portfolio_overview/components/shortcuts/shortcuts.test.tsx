// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { render } from '@testing-library/react'

// types
import type { BraveWallet } from '$wallet/constants/types'

// constants
import {
  LOCAL_STORAGE_KEYS, //
} from '$wallet/common/constants/local-storage-keys'

// hooks
import { useShieldedBalance } from '$wallet/common/hooks/use_shielded_balance'

// utils
import { loadTimeData } from '$web-common/loadTimeData'
import { WalletTestThemeProvider } from '$wallet/utils/test-utils'

// components
import { Shortcuts } from './shortcuts'

jest.mock('$wallet/common/hooks/use_shielded_balance')

const renderShortcuts = (props: {
  isEnabled?: boolean
  balance?: BraveWallet.ShieldedBalance
  isUnavailable?: boolean
}) => {
  const { balance, isEnabled = true, isUnavailable = false } = props
  jest.spyOn(loadTimeData, 'getBoolean').mockReturnValue(isEnabled)
  jest
    .mocked(useShieldedBalance)
    .mockReturnValue({ balance, isUnavailable, refresh: jest.fn() })
  return render(
    <MemoryRouter>
      <Shortcuts />
    </MemoryRouter>,
    { wrapper: WalletTestThemeProvider },
  ).container
}

describe('Shortcuts', () => {
  beforeEach(() => {
    window.localStorage.setItem(LOCAL_STORAGE_KEYS.HAS_PRIVATE_BALANCE, 'true')
  })

  afterEach(() => {
    jest.restoreAllMocks()
    window.localStorage.clear()
  })

  it('has nothing of the features that are off', () => {
    const container = renderShortcuts({ isEnabled: false })
    expect(container.querySelectorAll('button')).toHaveLength(1)
    expect(container).toHaveTextContent(S.BRAVE_WALLET_TOP_NAV_APPROVALS)
    expect(useShieldedBalance).not.toHaveBeenCalled()
  })

  it('only asks for the private balance if there is one', () => {
    window.localStorage.clear()
    const container = renderShortcuts({})
    expect(container.querySelectorAll('button')).toHaveLength(3)
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SHORTCUT_PRIVATE_BALANCE_DESCRIPTION,
    )
    expect(useShieldedBalance).not.toHaveBeenCalled()
  })

  it('shows the private balance as soon as it is known', () => {
    expect(renderShortcuts({})).toHaveTextContent(
      S.BRAVE_WALLET_SHORTCUT_LOADING,
    )
    expect(
      renderShortcuts({
        balance: {
          totals: { ready: '25000000', waiting: '0' },
          minimumDeposit: '0',
          depositFeeBps: 0,
          notes: [],
        },
      }),
    ).toHaveTextContent('25 USDC')
  })

  it('does not show zero or a spinner while approvals are unknown', () => {
    const container = renderShortcuts({
      balance: {
        totals: undefined,
        minimumDeposit: '0',
        depositFeeBps: 0,
        notes: [],
      },
    })
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SHORTCUT_PRIVATE_BALANCE_DESCRIPTION,
    )
    expect(container).not.toHaveTextContent('0 USDC')
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_SHORTCUT_LOADING)
  })

  it("doesn't wait for a private balance that is unavailable", () => {
    const container = renderShortcuts({ isUnavailable: true })
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SHORTCUT_PRIVATE_BALANCE_DESCRIPTION,
    )
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_SHORTCUT_LOADING)
  })
})
