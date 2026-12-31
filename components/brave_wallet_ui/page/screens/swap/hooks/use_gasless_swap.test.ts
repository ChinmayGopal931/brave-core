// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// Types
import { BraveWallet } from '$wallet/constants/types'
import { SwapParams } from '../constants/types'

// Utils
import { getAPIProxy } from '../../../../common/async/bridge'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import {
  mockDaiToken,
  mockUSDCoin,
} from '$wallet/stories/mock-data/mock-asset-options'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'

// Hooks
import { useGaslessSwap } from './use_gasless_swap'

const params: SwapParams = {
  fromNetwork: mockEthMainnet,
  fromAccount: mockAccount,
  fromToken: mockUSDCoin,
  fromAmount: '25',
  toAccountId: mockAccount.accountId,
  toToken: mockDaiToken,
  toAmount: '',
  slippageTolerance: '0.5',
}

const order = { sellAmount: '25000000' }
const route = {
  provider: BraveWallet.SwapProvider.kGasless,
  sourceAmount: '24600000',
  transactionParams: { gaslessTransactionParams: order },
} as BraveWallet.Gate3SwapRoute

const getTransactionWithRoute = () =>
  jest.fn().mockResolvedValue({
    response: { gate3Route: route },
    error: null,
    errorString: '',
  })

const prepareGaslessSwap = async (
  getTransaction: jest.Mock,
  overrides?: Partial<SwapParams>,
) => {
  const store = createMockStore({})
  getAPIProxy().swapService.getTransaction = getTransaction
  const { result } = renderHook(
    () => useGaslessSwap({ ...params, ...overrides }),
    renderHookOptionsWithMockStore(store),
  )
  const error = await act(() => result.current.prepareGaslessSwap(route))
  return { error, gaslessSwap: result.current.gaslessSwap }
}

describe('useGaslessSwap', () => {
  it('returns the order that the user has to sign', async () => {
    const getTransaction = getTransactionWithRoute()

    const { error, gaslessSwap } = await prepareGaslessSwap(getTransaction)
    expect(error).toBeUndefined()
    expect(gaslessSwap).toEqual({
      network: mockEthMainnet,
      fromToken: mockUSDCoin,
      toToken: mockDaiToken,
      params: expect.objectContaining({
        fromAmount: '25000000',
        provider: BraveWallet.SwapProvider.kGasless,
      }),
      route,
      order,
    })
    expect(getTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ gate3TransactionParams: gaslessSwap?.params }),
    )
  })

  it('sells the quoted amount if the user entered the other one', async () => {
    const { gaslessSwap } = await prepareGaslessSwap(
      getTransactionWithRoute(),
      { fromAmount: '', toAmount: '24.5' },
    )
    expect(gaslessSwap?.params.fromAmount).toBe('24600000')
    expect(gaslessSwap?.params.toAmount).toBe('')
  })

  it.each([
    'fromAccount',
    'fromNetwork',
    'fromToken',
    'toAccountId',
    'toToken',
  ] as const)('returns an error without %s', async (param) => {
    const getTransaction = getTransactionWithRoute()

    const { error, gaslessSwap } = await prepareGaslessSwap(getTransaction, {
      [param]: undefined,
    })
    expect(error?.gate3Error).toBeDefined()
    expect(gaslessSwap).toBeUndefined()
    expect(getTransaction).not.toHaveBeenCalled()
  })

  it.each([
    ['route', null],
    ['order', { gate3Route: { ...route, transactionParams: null } }],
  ])('returns an error if there is no %s', async (_, response) => {
    const getTransaction = jest
      .fn()
      .mockResolvedValue({ response, error: null, errorString: '' })

    const { error, gaslessSwap } = await prepareGaslessSwap(getTransaction)
    expect(error?.gate3Error).toBeDefined()
    expect(gaslessSwap).toBeUndefined()
  })

  it('returns an error if the request fails', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const getTransaction = jest.fn().mockRejectedValue(new Error('offline'))

    const { error, gaslessSwap } = await prepareGaslessSwap(getTransaction)
    expect(error?.gate3Error).toBeDefined()
    expect(gaslessSwap).toBeUndefined()
  })
})
