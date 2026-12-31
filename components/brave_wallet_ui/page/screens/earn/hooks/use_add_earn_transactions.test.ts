// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// utils
import {
  addEarnTransactions,
  EarnRequest,
} from '$wallet/common/slices/endpoints/earn/earn_transactions'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'

// hooks
import { useAddEarnTransactions } from './use_add_earn_transactions'

jest.mock('$wallet/common/slices/endpoints/earn/earn_transactions')

describe('useAddEarnTransactions', () => {
  it('tells if the user can confirm the transactions', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const request: EarnRequest = {
      type: 'deposit',
      optionId: 'usdc',
      accountId: mockAccount.accountId,
      amount: '1000000',
    }
    const { result } = renderHook(
      () => useAddEarnTransactions(),
      renderHookOptionsWithMockStore(createMockStore({})),
    )
    expect(await act(() => result.current.add(request))).toBe(true)
    expect(addEarnTransactions).toHaveBeenCalledWith(expect.anything(), request)
    expect(result.current.isError).toBe(false)

    jest.mocked(addEarnTransactions).mockRejectedValue(new Error('Not added'))
    expect(await act(() => result.current.add(request))).toBe(false)
    expect(result.current.isError).toBe(true)
  })
})
