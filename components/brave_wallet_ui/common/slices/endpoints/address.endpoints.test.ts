// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'
import { getAPIProxy } from '../../async/bridge'

// mocks
import {
  mockBitcoinAccount,
  mockZecAccount,
} from '$wallet/common/constants/mocks'

// hooks
import { useGenerateReceiveAddressMutation } from '../api.slice'

const getReceiveAddress = async (
  accountId: BraveWallet.AccountId,
  newAddress: string | null,
) => {
  const store = createMockStore({})
  const api = getAPIProxy()
  api.braveWalletService.generateReceiveAddress = jest.fn().mockResolvedValue({
    address: newAddress,
    errorMessage: newAddress ? null : 'offline',
  })
  Object.assign(api, {
    bitcoinWalletService: {
      getBitcoinAccountInfo: async () => ({
        accountInfo: {
          nextReceiveAddress: { addressString: 'latest address' },
        },
      }),
    },
  })
  const { result } = renderHook(
    () => useGenerateReceiveAddressMutation(),
    renderHookOptionsWithMockStore(store),
  )
  const [generateReceiveAddress] = result.current
  return act(() => generateReceiveAddress(accountId))
}

describe('address endpoints', () => {
  it('returns the latest Bitcoin address if the server is offline', async () => {
    const { accountId } = mockBitcoinAccount
    expect(await getReceiveAddress(accountId, 'new address')).toEqual({
      data: 'new address',
    })
    expect(await getReceiveAddress(accountId, null)).toEqual({
      data: 'latest address',
    })
  })

  it('returns an error if an account has no address', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    expect(await getReceiveAddress(mockZecAccount.accountId, null)).toEqual({
      error: expect.any(String),
    })
  })
})
