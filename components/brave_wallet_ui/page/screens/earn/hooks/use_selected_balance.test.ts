// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, renderHook } from '@testing-library/react'

// types
import type { EarnBalance } from '$wallet/utils/earn_balance_utils'

// utils
import { makeEarnRoute } from '$wallet/utils/routes-utils'

// hooks
import { useSelectedBalance } from './use_selected_balance'

// mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'

const [first, second] = [mockAccount, mockSolanaAccount].map(
  ({ accountId }) => ({ accountId }) as EarnBalance,
)

const renderSelected = (accountKey?: string) =>
  renderHook(
    ({ balances }: { balances: EarnBalance[] }) => useSelectedBalance(balances),
    {
      initialProps: { balances: [] as EarnBalance[] },
      wrapper: ({ children }) =>
        React.createElement(
          MemoryRouter,
          { initialEntries: [makeEarnRoute('usdc', accountKey)] },
          children,
        ),
    },
  )

describe('useSelectedBalance', () => {
  it('starts with the first balance', () => {
    const { rerender, result } = renderSelected()
    expect(result.current[0]).toBeUndefined()

    rerender({ balances: [first, second] })
    expect(result.current[0]).toBe(first)
  })

  it('starts with the account in the URL', () => {
    const { rerender, result } = renderSelected(second.accountId.uniqueKey)
    rerender({ balances: [first, second] })
    expect(result.current[0]).toBe(second)
  })

  it('starts with the first balance if the URL has another account', () => {
    const { rerender, result } = renderSelected('unknown')
    rerender({ balances: [first, second] })
    expect(result.current[0]).toBe(first)
  })

  it('never changes the account by itself', () => {
    const { rerender, result } = renderSelected()
    rerender({ balances: [first, second] })
    rerender({ balances: [second, first] })
    expect(result.current[0]).toBe(first)

    act(() => result.current[1](second.accountId.uniqueKey))
    expect(result.current[0]).toBe(second)

    // The node didn't answer for this account.
    rerender({ balances: [first] })
    expect(result.current[0]).toBeUndefined()

    rerender({ balances: [first, second] })
    expect(result.current[0]).toBe(second)
  })
})
