// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { loadTimeData } from '$web-common/loadTimeData'
import { makeGate3Error } from '$wallet/page/screens/swap/swap.utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'
import { getAPIProxy } from '../../async/bridge'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'

// hooks
import { useGenerateSwapQuoteMutation } from '../api.slice'

const { kDerived, kHardware } = BraveWallet.AccountKind
const { kGasless, kZeroEx } = BraveWallet.SwapProvider

const getQuote = async (
  isGaslessSwapEnabled: boolean,
  kind: BraveWallet.AccountKind,
  answer = {},
) => {
  jest
    .spyOn(loadTimeData, 'getBoolean')
    .mockImplementation(
      (key) => key !== 'isGaslessSwapEnabled' || isGaslessSwapEnabled,
    )
  const store = createMockStore({})
  getAPIProxy().swapService.getQuote = jest.fn().mockResolvedValue({
    response: {
      gate3Quote: { routes: [{ provider: kGasless }, { provider: kZeroEx }] },
    },
    fees: null,
    error: null,
    errorString: '',
    ...answer,
  })
  const { result } = renderHook(
    () => useGenerateSwapQuoteMutation(),
    renderHookOptionsWithMockStore(store),
  )
  const [generateSwapQuote] = result.current
  return await act(() =>
    generateSwapQuote({
      fromAccountId: { ...mockAccount.accountId, kind },
    } as BraveWallet.SwapQuoteParams).unwrap(),
  )
}

const getQuotedProviders = async (
  isGaslessSwapEnabled: boolean,
  kind: BraveWallet.AccountKind,
) => {
  const { response } = await getQuote(isGaslessSwapEnabled, kind)
  return response?.gate3Quote?.routes.map(({ provider }) => provider)
}

describe('swap endpoints', () => {
  it('returns gasless routes only if the feature is on', async () => {
    expect(await getQuotedProviders(true, kDerived)).toEqual([
      kGasless,
      kZeroEx,
    ])
    expect(await getQuotedProviders(false, kDerived)).toEqual([kZeroEx])
  })

  it('returns no gasless routes for hardware accounts', async () => {
    expect(await getQuotedProviders(true, kHardware)).toEqual([kZeroEx])
  })

  it('says why a hardware account gets no quote', async () => {
    const error = makeGate3Error('The amount is too low')
    const quote = await getQuote(true, kHardware, { response: null, error })
    expect(quote.error).toEqual(error)
  })
})
