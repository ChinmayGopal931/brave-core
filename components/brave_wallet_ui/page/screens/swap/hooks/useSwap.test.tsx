// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { createMemoryHistory } from 'history'
import { Router } from 'react-router-dom'

// Types
import { BraveWallet } from '$wallet/constants/types'

// Utils
import { getAPIProxy } from '../../../../common/async/bridge'
import { makeSwapOrBridgeRoute } from '$wallet/utils/routes-utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import {
  mockAccount,
  mockZecAccount,
  mockZecMainnetNetwork,
} from '$wallet/common/constants/mocks'
import {
  mockAccountAssetOptions,
  mockBasicAttentionToken,
  mockDaiToken,
  mockUSDCoin,
  mockZecToken,
} from '$wallet/stories/mock-data/mock-asset-options'
import { MAINNET_USDC_CONTRACT_ADDRESS } from '$wallet/common/constants/magics'
import { mockNetworks } from '$wallet/stories/mock-data/mock-networks'
import {
  mockShieldedZCashAccountInfo, //
} from '$wallet/stories/mock-data/mock-zcash-account-info'

// Hooks
import { useSwap } from './useSwap'

const mainnetUsdc = {
  ...mockUSDCoin,
  contractAddress: MAINNET_USDC_CONTRACT_ADDRESS.toLowerCase(),
}

const mockRoute = {
  id: 'route',
  provider: BraveWallet.SwapProvider.kLiFi,
  steps: [] as BraveWallet.Gate3SwapRouteStep[],
  sourceAmount: '12000000',
  destinationAmount: '11000000000000000000',
  destinationAmountMin: '10000000000000000000',
  networkFee: { amount: '2000', decimals: 18, symbol: 'ETH' },
  depositAddress: '0x1231DEB6f5749EF6cE6943a275A1D3E7486F4EaE',
  requiresTokenAllowance: true,
} as BraveWallet.Gate3SwapRoute

const mockGaslessRoute = {
  ...mockRoute,
  provider: BraveWallet.SwapProvider.kGasless,
  gasless: true,
  requiresTokenAllowance: false,
  transactionParams: { gaslessTransactionParams: { sellAmount: '12000000' } },
} as BraveWallet.Gate3SwapRoute

const shieldedZecToken = {
  ...mockZecToken,
  zcashTokenType: BraveWallet.ZCashTokenType.kIronwood,
}

const renderSwap = async ({
  path = makeSwapOrBridgeRoute({
    fromToken: mainnetUsdc,
    fromAccount: mockAccount,
    toToken: mockDaiToken,
  }),
  savedAmount,
  accountKind = BraveWallet.AccountKind.kDerived,
  nativeBalance = '2000',
  routes = [mockRoute],
}: {
  path?: string
  savedAmount?: string
  accountKind?: BraveWallet.AccountKind
  nativeBalance?: string
  routes?: BraveWallet.Gate3SwapRoute[]
} = {}) => {
  const account = {
    ...mockAccount,
    accountId: { ...mockAccount.accountId, kind: accountKind },
  }
  const store = createMockStore(
    { walletStateOverride: { isWalletCreated: true } },
    {
      accountInfos: [account, mockZecAccount],
      networks: [...mockNetworks, mockZecMainnetNetwork],
      userAssets: [...mockAccountAssetOptions, mainnetUsdc, shieldedZecToken],
    },
  )
  const { jsonRpcService, swapService, zcashWalletService } = getAPIProxy()
  const { allNetworks } = await jsonRpcService.getAllNetworks()
  jest.spyOn(jsonRpcService, 'getAllNetworks').mockResolvedValue({
    allNetworks: {
      ...allNetworks,
      swapChainIds: [mockUSDCoin.chainId, mockZecToken.chainId],
    },
  })
  jest
    .spyOn(jsonRpcService, 'getERC20TokenBalances')
    .mockImplementation(async (contracts: string[]) => ({
      balances: contracts.map((contractAddress) => ({
        contractAddress,
        balance:
          contractAddress.toLowerCase() === mainnetUsdc.contractAddress
            ? '25000000'
            : nativeBalance,
      })),
      error: BraveWallet.ProviderError.kSuccess,
      errorMessage: '',
    }))
  jest.spyOn(jsonRpcService, 'getERC20TokenAllowance').mockResolvedValue({
    allowance: '0',
    error: BraveWallet.ProviderError.kSuccess,
    errorMessage: '',
  })
  zcashWalletService.getZCashAccountInfo = async () => ({
    accountInfo: mockShieldedZCashAccountInfo,
  })
  zcashWalletService.getBalance = async () => ({
    balance: {
      totalBalance: BigInt(1_250_000_000),
      transparentBalance: BigInt(0),
      orchardBalance: BigInt(0),
      orchardPendingBalance: BigInt(0),
      ironwoodBalance: BigInt(1_250_000_000),
      ironwoodPendingBalance: BigInt(0),
      balances: {},
    },
    errorMessage: null,
  })
  const getQuote = jest.spyOn(swapService, 'getQuote').mockResolvedValue({
    response: {
      gate3Quote: { routes },
      jupiterQuote: undefined,
      zeroExQuote: undefined,
    },
    fees: null,
    error: null,
    errorString: '',
  })

  const history = createMemoryHistory<{ fromAmount: string } | undefined>()
  history.replace(path, savedAmount ? { fromAmount: savedAmount } : undefined)
  const { wrapper: StoreWrapper } = renderHookOptionsWithMockStore(store)
  const { result } = renderHook(() => useSwap(), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <Router history={history}>
        <StoreWrapper>{children}</StoreWrapper>
      </Router>
    ),
  })
  await waitFor(() => expect(result.current.toToken).toBeDefined())

  const enterAmount = async () => {
    await act(() => result.current.handleOnSetFromAmount('12'))
    await waitFor(
      () => expect(result.current.quoteOptions).toHaveLength(routes.length),
      { timeout: 3000 },
    )
  }
  return { enterAmount, getQuote, history, result }
}

describe('useSwap', () => {
  it("warns if the account can't pay the network fee", async () => {
    const { enterAmount, result } = await renderSwap({ nativeBalance: '1999' })
    await enterAmount()
    expect(result.current.swapValidationError).toBe('insufficientFundsForGas')
  })

  it('takes the network fee of shielded ZEC from the shielded balance', async () => {
    const { enterAmount, result } = await renderSwap({
      path: makeSwapOrBridgeRoute({
        fromToken: shieldedZecToken,
        fromAccount: mockZecAccount,
        toToken: mockUSDCoin,
        toAccountId: mockAccount.accountId,
        routeType: 'bridge',
      }),
      routes: [
        {
          ...mockRoute,
          networkFee: { amount: '15000', decimals: 8, symbol: 'ZEC' },
        },
      ],
    })
    await enterAmount()
    expect(result.current.fromToken).toEqual(shieldedZecToken)
    expect(result.current.swapValidationError).toBeUndefined()
  })

  it('keeps the picked route when the next quote comes', async () => {
    const makeRoutes = (quote: string) =>
      [
        { tool: 'Relay', fee: '2001' },
        { tool: 'Across', fee: '2000' },
        { tool: 'Stargate', fee: '1000' },
      ].map(({ tool, fee }) => ({
        ...mockRoute,
        id: `${tool} ${quote}`,
        steps: [
          { tool: { name: tool } },
        ] as unknown as BraveWallet.Gate3SwapRouteStep[],
        networkFee: { ...mockRoute.networkFee!, amount: fee },
      }))
    const { enterAmount, getQuote, result } = await renderSwap({
      routes: makeRoutes('1'),
    })
    await enterAmount()
    // The first route costs more than the account has.
    expect(result.current.selectedQuoteOptionId).toBe('Across 1')
    expect(result.current.swapValidationError).toBe('insufficientAllowance')

    await act(async () => result.current.onSelectQuoteOption('Relay 1'))
    expect(result.current.selectedQuoteOption?.id).toBe('Relay 1')
    expect(result.current.swapValidationError).toBe('insufficientFundsForGas')

    await act(async () => result.current.onSelectQuoteOption('Stargate 1'))
    const quote = await getQuote.mock.results[0].value
    getQuote.mockResolvedValue({
      ...quote,
      response: { ...quote.response, gate3Quote: { routes: makeRoutes('2') } },
    })
    await act(async () => result.current.handleQuoteRefresh())
    await waitFor(
      () => expect(result.current.selectedQuoteOptionId).toBe('Stargate 2'),
      { timeout: 3000 },
    )
  })

  it('leaves out the USDC-only gasless provider when selling DAI', async () => {
    const { result } = await renderSwap({
      path: makeSwapOrBridgeRoute({
        fromToken: mockDaiToken,
        fromAccount: mockAccount,
        toToken: mockUSDCoin,
      }),
    })
    expect(result.current.fromToken?.symbol).toBe('DAI')
    expect(result.current.availableProvidersForSwap).not.toContain(
      BraveWallet.SwapProvider.kGasless,
    )
  })

  it('matches USDC by contract, not by symbol', async () => {
    const { result } = await renderSwap({
      path: makeSwapOrBridgeRoute({
        fromToken: mockUSDCoin,
        fromAccount: mockAccount,
        toToken: mockDaiToken,
      }),
    })
    expect(result.current.fromToken?.symbol).toBe('USDC')
    expect(result.current.availableProvidersForSwap).not.toContain(
      BraveWallet.SwapProvider.kGasless,
    )
  })

  it('offers no gasless swaps to hardware accounts', async () => {
    const { kGasless, kLiFi } = BraveWallet.SwapProvider
    const { result } = await renderSwap()
    expect(result.current.availableProvidersForSwap).toContain(kGasless)

    const { result: hardwareResult } = await renderSwap({
      accountKind: BraveWallet.AccountKind.kHardware,
    })
    const { availableProvidersForSwap } = hardwareResult.current
    expect(availableProvidersForSwap).not.toContain(kGasless)
    expect(availableProvidersForSwap).toContain(kLiFi)
  })

  it('offers gasless swaps before an account is selected', async () => {
    const { result } = await renderSwap({
      path: makeSwapOrBridgeRoute({
        fromToken: mainnetUsdc,
        toToken: mockDaiToken,
        toAccountId: mockAccount.accountId,
      }),
    })
    expect(result.current.fromAccount).toBeUndefined()
    expect(result.current.availableProvidersForSwap).toContain(
      BraveWallet.SwapProvider.kGasless,
    )
  })

  it.each([
    ['from', shieldedZecToken, mockZecAccount, mockUSDCoin, mockAccount],
    ['to', mockUSDCoin, mockAccount, shieldedZecToken, mockZecAccount],
  ])(
    'offers only services that can bridge %s Zcash',
    async (_, fromToken, fromAccount, toToken, { accountId }) => {
      const { kAuto, kNearIntents } = BraveWallet.SwapProvider
      const { result } = await renderSwap({
        path: makeSwapOrBridgeRoute({
          fromToken,
          fromAccount,
          toToken,
          toAccountId: accountId,
          routeType: 'bridge',
        }),
      })
      expect(result.current.availableProvidersForSwap).toEqual([
        kAuto,
        kNearIntents,
      ])
    },
  )

  it('shows an error if there is no order for a gasless swap', async () => {
    const { enterAmount, result } = await renderSwap({
      nativeBalance: '0',
      routes: [mockGaslessRoute],
    })
    jest.spyOn(getAPIProxy().swapService, 'getTransaction').mockResolvedValue({
      response: null,
      error: null,
      errorString: '',
    })

    await enterAmount()
    await act(() => result.current.onSubmit())
    expect(result.current.gaslessSwap).toBeUndefined()
    expect(result.current.swapValidationError).toBe('unknownError')
    expect(result.current.fromAmount).toBe('12')
  })

  it('empties the form when the user signs a gasless swap', async () => {
    const { enterAmount, result } = await renderSwap({
      nativeBalance: '0',
      routes: [mockGaslessRoute],
    })
    const { swapService } = getAPIProxy()
    jest.spyOn(swapService, 'getTransaction').mockResolvedValue({
      response: {
        gate3Route: mockGaslessRoute,
        jupiterTransaction: undefined,
        zeroExTransaction: undefined,
      },
      error: null,
      errorString: '',
    })

    await enterAmount()
    expect(result.current.swapValidationError).toBeUndefined()

    await act(() => result.current.onSubmit())
    expect(result.current.gaslessSwap?.route).toEqual(mockGaslessRoute)
    expect(result.current.fromAmount).toBe('12')

    await act(async () => result.current.onSignGaslessSwap())
    expect(result.current.gaslessSwap).toBeDefined()
    expect(result.current.fromAmount).toBe('')
    expect(result.current.toAmount).toBe('')
    expect(result.current.quoteOptions).toHaveLength(0)

    await act(async () => result.current.onCloseGaslessSwap())
    expect(result.current.gaslessSwap).toBeUndefined()
  })

  it('gets no quote for a gasless swap that is signed already', async () => {
    const { enterAmount, getQuote, result } = await renderSwap({
      nativeBalance: '0',
      routes: [mockGaslessRoute],
    })
    await enterAmount()
    getQuote.mockClear()

    await act(async () => {
      result.current.handleQuoteRefresh()
      result.current.onSignGaslessSwap()
      // Longer than a refresh waits.
      await new Promise((resolve) => setTimeout(resolve, 900))
    })
    expect(getQuote).not.toHaveBeenCalled()
    expect(result.current.toAmount).toBe('')
  })

  it('saves the amount when it asks for an approval', async () => {
    const { enterAmount, history, result } = await renderSwap()
    const { ethTxManagerProxy, txService } = getAPIProxy()
    ethTxManagerProxy.makeERC20ApproveData = jest
      .fn()
      .mockResolvedValue({ success: true, data: [] })
    const addTransaction = jest
      .fn()
      .mockResolvedValue({ success: true, txMetaId: '1', errorMessage: '' })
    txService.addUnapprovedEvmTransaction = addTransaction

    await enterAmount()
    expect(result.current.swapValidationError).toBe('insufficientAllowance')
    expect(history.location.state).toBeUndefined()

    await act(() => result.current.onSubmit())
    expect(addTransaction).toHaveBeenCalledTimes(1)
    expect(history.location.state).toEqual({ fromAmount: '12' })
  })

  it('brings back the amount after an approval and gets its quote', async () => {
    const { getQuote, result } = await renderSwap({ savedAmount: '12' })

    await waitFor(() => expect(result.current.fromAmount).toBe('12'))
    await waitFor(
      () =>
        expect(getQuote).toHaveBeenCalledWith(
          expect.objectContaining({ fromAmount: '12000000' }),
        ),
      { timeout: 3000 },
    )
  })

  it('lets the user empty the amount that came back', async () => {
    const { result } = await renderSwap({ savedAmount: '12' })
    await waitFor(() => expect(result.current.fromAmount).toBe('12'))

    await act(() => result.current.handleOnSetFromAmount(''))
    expect(result.current.fromAmount).toBe('')
  })

  it('drops the saved amount when another token is selected', async () => {
    const { history, result } = await renderSwap({ savedAmount: '12' })
    await waitFor(() => expect(result.current.fromAmount).toBe('12'))

    await act(() =>
      result.current.onSelectFromToken(mockBasicAttentionToken, mockAccount),
    )
    expect(result.current.fromToken).toEqual(mockBasicAttentionToken)
    expect(result.current.fromAmount).toBe('')
    expect(history.location.state).toBeUndefined()
  })
})
