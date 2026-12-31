// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { getAPIProxy } from '../../../../common/async/bridge'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockZecAccount } from '$wallet/common/constants/mocks'

// hooks
import { useNewShieldedAddress } from './use_new_shielded_address'

const { accountId } = mockZecAccount
const otherAccountId = { ...accountId, uniqueKey: 'other' }

const renderAddress = () => {
  const store = createMockStore({})
  let count = 0
  const renewShieldedAddress = jest.fn(async () => ({
    accountInfo: {
      orchardAddress: `address ${++count}`,
    } as BraveWallet.ZCashAccountInfo,
  }))
  getAPIProxy().zcashWalletService.renewShieldedAddress = renewShieldedAddress
  const hook = renderHook(useNewShieldedAddress, {
    ...renderHookOptionsWithMockStore(store),
    initialProps: accountId,
  })
  return { ...hook, renewShieldedAddress }
}

describe('useNewShieldedAddress', () => {
  it('gets one address for each account that is shown', async () => {
    const { renewShieldedAddress, rerender, result } = renderAddress()
    await waitFor(() =>
      expect(result.current.accountInfo?.orchardAddress).toBe('address 1'),
    )

    // The registry of the accounts can return a new object.
    rerender({ ...accountId })
    expect(result.current.accountInfo?.orchardAddress).toBe('address 1')
    expect(renewShieldedAddress).toHaveBeenCalledTimes(1)

    rerender(otherAccountId)
    expect(result.current.accountInfo).toBeUndefined()
    await waitFor(() =>
      expect(result.current.accountInfo?.orchardAddress).toBe('address 2'),
    )
    expect(renewShieldedAddress).toHaveBeenLastCalledWith(otherAccountId)
  })

  it('forgets the old address when leaving the shielded account', async () => {
    const { rerender, result } = renderAddress()
    await waitFor(() =>
      expect(result.current.accountInfo?.orchardAddress).toBe('address 1'),
    )
    rerender(undefined)
    expect(result.current.accountInfo).toBeUndefined()
    rerender(accountId)
    expect(result.current.accountInfo).toBeUndefined()
    await waitFor(() =>
      expect(result.current.accountInfo?.orchardAddress).toBe('address 2'),
    )
  })

  it('gets another address on demand', async () => {
    const { result } = renderAddress()
    await waitFor(() => expect(result.current.accountInfo).toBeDefined())

    await act(async () => result.current.renewAddress())
    expect(result.current.accountInfo?.orchardAddress).toBe('address 2')
  })

  it('reports an error', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const { renewShieldedAddress, result } = renderAddress()
    await waitFor(() => expect(result.current.accountInfo).toBeDefined())

    renewShieldedAddress.mockRejectedValueOnce(new Error('locked'))
    await act(async () => result.current.renewAddress())
    expect(result.current.isError).toBe(true)
    expect(result.current.accountInfo).toBeUndefined()
  })
})
