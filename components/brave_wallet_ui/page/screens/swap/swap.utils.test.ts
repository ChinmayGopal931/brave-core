// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// Types
import { BraveWallet } from '$wallet/constants/types'
import { SwapParams } from './constants/types'

// Utils
import Amount from '$wallet/utils/amount'
import {
  getDefaultGate3Route,
  getGate3QuoteOptions,
  getGate3RouteKey,
  makeGate3QuoteParams,
} from './swap.utils'

// Mocks
import { mockAccount, mockBitcoinAccount } from '$wallet/common/constants/mocks'
import {
  mockDaiToken,
  mockUSDCoin,
} from '$wallet/stories/mock-data/mock-asset-options'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'

const makeRoute = (
  id: string,
  gasless: boolean,
  fee?: string,
): BraveWallet.Gate3SwapRoute =>
  ({
    id,
    gasless,
    networkFee: fee && { amount: fee, decimals: 18, symbol: 'ETH' },
  }) as BraveWallet.Gate3SwapRoute

describe('makeGate3QuoteParams', () => {
  const { kAuto } = BraveWallet.SwapProvider
  const params: SwapParams = {
    fromAccount: mockAccount,
    fromToken: mockUSDCoin,
    fromAmount: '1.5',
    fromNetwork: mockEthMainnet,
    toAccountId: mockAccount.accountId,
    toToken: mockDaiToken,
    toAmount: '',
    slippageTolerance: '0.5',
  }

  it('converts the amounts to the smallest unit', () => {
    expect(makeGate3QuoteParams(params, kAuto)).toMatchObject({
      fromAmount: '1500000',
      toAmount: '',
      provider: kAuto,
    })
    expect(
      makeGate3QuoteParams({ ...params, fromAmount: '', toAmount: '2' }, kAuto),
    ).toMatchObject({ fromAmount: '', toAmount: '2000000000000000000' })
  })

  it('uses the fetched address of an account without a fixed one', () => {
    const fetched = { fromAccountAddress: 'bc1from', toAccountAddress: 'bc1to' }
    expect(
      makeGate3QuoteParams(
        {
          ...params,
          ...fetched,
          fromAccount: mockBitcoinAccount,
          toAccountId: mockBitcoinAccount.accountId,
        },
        kAuto,
      ),
    ).toMatchObject({
      fromAccountId: { address: 'bc1from' },
      toAccountId: { address: 'bc1to' },
    })
    expect(
      makeGate3QuoteParams({ ...params, ...fetched }, kAuto),
    ).toMatchObject({
      fromAccountId: mockAccount.accountId,
      toAccountId: mockAccount.accountId,
    })
  })

  it.each(['fromAccount', 'fromToken', 'toAccountId', 'toToken'] as const)(
    'returns nothing without %s',
    (param) => {
      expect(
        makeGate3QuoteParams({ ...params, [param]: undefined }, kAuto),
      ).toBeUndefined()
    },
  )
})

describe('getGate3QuoteOptions', () => {
  const getGaslessFee = (route: Partial<BraveWallet.Gate3SwapRoute>) =>
    getGate3QuoteOptions({
      quote: {
        routes: [
          {
            steps: [],
            sourceAmount: '1500000',
            destinationAmount: '1',
            destinationAmountMin: '1',
            networkFee: { amount: '310000', decimals: 6, symbol: 'USDC' },
            ...route,
          } as unknown as BraveWallet.Gate3SwapRoute,
        ],
      },
      fromToken: mockUSDCoin,
      toToken: mockDaiToken,
      fromNetwork: mockEthMainnet,
      spotPrices: [],
      defaultFiatCurrency: 'usd',
    })[0].gaslessFee

  it('shows the fee of a gasless swap in the sold token', () => {
    const { kGasless, kLiFi } = BraveWallet.SwapProvider
    expect(getGaslessFee({ provider: kGasless })).toBe('0.31 USDC')
    expect(getGaslessFee({ provider: kGasless, networkFee: undefined })).toBe(
      undefined,
    )
    expect(getGaslessFee({ provider: kLiFi })).toBeUndefined()
  })
})

describe('getDefaultGate3Route', () => {
  const routes = [
    makeRoute('best', false, '4000'),
    makeRoute('cheap', false, '1000'),
    makeRoute('gasless', true, '20000'),
  ]

  it('returns the best route whose network fee can be paid', () => {
    expect(getDefaultGate3Route(routes, new Amount('4000'))?.id).toBe('best')
    expect(getDefaultGate3Route(routes, new Amount('3999'))?.id).toBe('cheap')
    expect(getDefaultGate3Route(routes, new Amount('0'))?.id).toBe('gasless')
  })

  it('returns the best route if no network fee can be paid', () => {
    expect(getDefaultGate3Route(routes.slice(0, 2), new Amount('0'))?.id).toBe(
      'best',
    )
  })

  it('returns the best route without a network fee', () => {
    const free = makeRoute('free', false)
    expect(getDefaultGate3Route([routes[0], free], Amount.zero())).toBe(free)
  })

  it.each([undefined, Amount.empty()])(
    'returns the best route while the balance is unknown (%s)',
    (balance) => {
      expect(getDefaultGate3Route(routes, balance)?.id).toBe('best')
    },
  )

  it('returns nothing without routes', () => {
    expect(getDefaultGate3Route([], new Amount('0'))).toBeUndefined()
  })
})

describe('getGate3RouteKey', () => {
  const makeRouteWithTools = (
    id: string,
    provider: BraveWallet.SwapProvider,
    ...tools: string[]
  ) =>
    ({
      id,
      provider,
      steps: tools.map((name) => ({ tool: { name } })),
    }) as BraveWallet.Gate3SwapRoute
  const { kLiFi, kSquid } = BraveWallet.SwapProvider

  it('is the same for the same route in the next quote', () => {
    expect(getGate3RouteKey(makeRouteWithTools('1', kLiFi, 'Relay'))).toBe(
      getGate3RouteKey(makeRouteWithTools('2', kLiFi, 'Relay')),
    )
  })

  it('is different for another provider or another tool', () => {
    const key = getGate3RouteKey(makeRouteWithTools('1', kLiFi, 'Relay'))
    expect(getGate3RouteKey(makeRouteWithTools('1', kSquid, 'Relay'))).not.toBe(
      key,
    )
    expect(getGate3RouteKey(makeRouteWithTools('1', kLiFi, 'Across'))).not.toBe(
      key,
    )
  })
})
