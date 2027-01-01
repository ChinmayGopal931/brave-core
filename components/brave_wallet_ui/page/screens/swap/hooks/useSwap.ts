// Copyright (c) 2023 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'
import { useHistory, useLocation } from 'react-router'

// Options
import { SwapAndSendOptions } from '../../../../options/swap-and-send-options'

// Hooks
import { useGate3 } from './useGate3'
import { useGaslessSwap } from './use_gasless_swap'
import { useDebouncedCallback } from './useDebouncedCallback'
import {
  useScopedBalanceUpdater, //
} from '../../../../common/hooks/use-scoped-balance-updater'
import { useQuery } from '../../../../common/hooks/use-query'
import {
  useTokenAllowance, //
} from '../../../../common/hooks/use_token_allowance'

// Types and constants
import {
  SwapValidationErrorType,
  SwapParamsOverrides,
  SwapParams,
} from '../constants/types'
import { BraveWallet, WalletRoutes } from '../../../../constants/types'

// Utils
import { getLocale } from '$web-common/locale'
import { isHardwareAccount } from '$wallet/utils/account-utils'
import Amount from '../../../../utils/amount'
// FIXME(onyb): move makeNetworkAsset to utils/assets-utils
import {
  isGaslessSwapPair,
  isLegacyShieldedToken,
  isNativeAsset,
  isShieldedToken,
} from '../../../../utils/asset-utils'
import { makeNetworkAsset } from '../../../../options/asset-options'
import {
  getPriceRequestsForTokens,
  getTokenPriceAmountFromRegistry,
} from '../../../../utils/pricing-utils'
import { getBalance } from '../../../../utils/balance-utils'
import { networkSupportsAccount } from '../../../../utils/network-utils'
import {
  getDefaultGate3Route,
  getGate3RouteKey,
  getGate3FromAmount,
  getGate3ToAmount,
  getGate3QuoteOptions,
} from '../swap.utils'
import {
  makeSwapOrBridgeRoute, //
} from '../../../../utils/routes-utils'

// Queries
import {
  useGetDefaultFiatCurrencyQuery,
  useGetSwapSupportedNetworksQuery,
  useGetTokenSpotPricesQuery,
  useGenerateSwapQuoteMutation,
  useGetZCashAccountInfoQuery,
} from '../../../../common/slices/api.slice'
import { querySubscriptionOptions60s } from '../../../../common/slices/constants'
import { AccountInfoEntity } from '../../../../common/slices/entities/account-info.entity'
import { TokenBalancesRegistry } from '../../../../common/slices/entities/token-balance.entity'
import {
  useAccountFromAddressQuery,
  useGetCombinedTokensListQuery,
  useReceiveAddressQuery,
} from '../../../../common/slices/api.slice.extra'

const hasDecimalsOverflow = (
  amount: string,
  asset?: BraveWallet.BlockchainToken,
) => {
  if (!asset) {
    return false
  }

  const amountBaseWrapped = new Amount(amount).multiplyByDecimals(
    asset.decimals,
  )
  if (!amountBaseWrapped.value) {
    return false
  }

  const decimalPlaces = amountBaseWrapped.value.decimalPlaces()
  return decimalPlaces !== null && decimalPlaces > 0
}

const getTokenFromParam = (
  contractOrSymbol: string,
  network: BraveWallet.NetworkInfo,
  tokenList: BraveWallet.BlockchainToken[],
  zcashTokenType: BraveWallet.ZCashTokenType,
) => {
  const token = tokenList.find(
    (token) =>
      (token.chainId === network.chainId
        && token.coin === network.coin
        && token.contractAddress.toLowerCase()
          === contractOrSymbol.toLowerCase()
        && token.zcashTokenType === zcashTokenType)
      || (token.chainId === network.chainId
        && token.coin === network.coin
        && token.contractAddress === ''
        && token.symbol.toLowerCase() === contractOrSymbol.toLowerCase()
        && token.zcashTokenType === zcashTokenType),
  )
  if (token && isLegacyShieldedToken(token)) {
    return undefined
  }
  return token
}

const getAssetBalance = (
  token: BraveWallet.BlockchainToken,
  fromAccount?: BraveWallet.AccountInfo,
  tokenBalancesRegistry?: TokenBalancesRegistry,
): Amount => {
  if (!fromAccount) {
    return Amount.zero()
  }

  return new Amount(
    getBalance(fromAccount.accountId, token, tokenBalancesRegistry),
  )
}

// Coin types supported by each provider for swaps (same-chain)
const swapProviderCoins = new Map<
  BraveWallet.SwapProvider,
  BraveWallet.CoinType[]
>([
  [BraveWallet.SwapProvider.kJupiter, [BraveWallet.CoinType.SOL]],
  [BraveWallet.SwapProvider.kLiFi, [BraveWallet.CoinType.ETH]],
  [BraveWallet.SwapProvider.kZeroEx, [BraveWallet.CoinType.ETH]],
  [BraveWallet.SwapProvider.kSquid, [BraveWallet.CoinType.ETH]],
  [
    BraveWallet.SwapProvider.kNearIntents,
    [BraveWallet.CoinType.ETH, BraveWallet.CoinType.SOL],
  ],
  [BraveWallet.SwapProvider.kGasless, [BraveWallet.CoinType.ETH]],
])

// Coin types supported by each provider for bridges (cross-chain)
const bridgeProviderCoins = new Map<
  BraveWallet.SwapProvider,
  BraveWallet.CoinType[]
>([
  [
    BraveWallet.SwapProvider.kLiFi,
    [BraveWallet.CoinType.ETH, BraveWallet.CoinType.SOL],
  ],
  [BraveWallet.SwapProvider.kSquid, [BraveWallet.CoinType.ETH]],
  [
    BraveWallet.SwapProvider.kNearIntents,
    [
      BraveWallet.CoinType.ETH,
      BraveWallet.CoinType.SOL,
      BraveWallet.CoinType.BTC,
      BraveWallet.CoinType.ZEC,
      BraveWallet.CoinType.ADA,
    ],
  ],
])

// An approval takes the place of this screen in the panel, so the amount waits
// in the location until the screen is back.
type SwapLocationState = { fromAmount?: string } | undefined

export const useSwap = () => {
  // routing
  const query = useQuery()
  const history = useHistory<SwapLocationState>()
  const { pathname, state: locationState } = useLocation<SwapLocationState>()
  const isBridge = pathname.includes(WalletRoutes.Bridge)

  // Queries
  // FIXME(onyb): what happens when defaultFiatCurrency is empty
  const { data: defaultFiatCurrency } = useGetDefaultFiatCurrencyQuery()
  const { data: supportedNetworks } = useGetSwapSupportedNetworksQuery()
  const { data: fullTokenList } = useGetCombinedTokensListQuery()
  const fromAccountIdFromParams = query.get('fromAccountId') ?? undefined
  const { account: fromAccount } = useAccountFromAddressQuery(
    fromAccountIdFromParams,
  )
  const toAccountIdFromParams = query.get('toAccountId') ?? undefined
  const { account: toAccount } = useAccountFromAddressQuery(
    toAccountIdFromParams,
  )
  const toAccountId = toAccount?.accountId ?? undefined

  // For UTXO-based accounts, the address field in the accountId is empty,
  // so we need to use useReceiveAddressQuery to get the actual receive address.
  const {
    receiveAddress: toAccountAddress,
    isFetchingAddress: isFetchingToAccountAddress,
  } = useReceiveAddressQuery(toAccountId)
  const {
    receiveAddress: fromAccountAddress,
    isFetchingAddress: isFetchingFromAccountAddress,
  } = useReceiveAddressQuery(fromAccount?.accountId)
  const { data: fromZCashAccountInfo } = useGetZCashAccountInfoQuery(
    fromAccount?.accountId.coin === BraveWallet.CoinType.ZEC
      ? fromAccount.accountId
      : skipToken,
  )
  const { data: toZCashAccountInfo } = useGetZCashAccountInfoQuery(
    toAccountId?.coin === BraveWallet.CoinType.ZEC ? toAccountId : skipToken,
  )
  const needsBaseAddressResolution = useMemo(() => {
    const needsToAddressResolution =
      toAccountId
      && !toAccountId.address
      && (isFetchingToAccountAddress || !toAccountAddress)

    const needsFromAddressResolution =
      fromAccount
      && !fromAccount.accountId.address
      && (isFetchingFromAccountAddress || !fromAccountAddress)

    return needsToAddressResolution || needsFromAddressResolution
  }, [
    toAccountId,
    toAccountAddress,
    isFetchingToAccountAddress,
    fromAccount,
    fromAccountAddress,
    isFetchingFromAccountAddress,
  ])
  const fromContractOrSymbolFromParams = query.get('fromToken') ?? undefined
  const fromChainIdFromParams = query.get('fromChainId') ?? undefined

  // State
  const [fromAmount, setFromAmount] = useState<string>('')
  const [toAmount, setToAmount] = useState<string>('')
  const [selectingFromOrTo, setSelectingFromOrTo] = useState<
    'from' | 'to' | undefined
  >(undefined)
  const [editingFromOrToAmount, setEditingFromOrToAmount] = useState<
    'from' | 'to'
  >('from')
  const [selectedSwapAndSendOption, setSelectedSwapAndSendOption] =
    useState<string>(SwapAndSendOptions[0].name)
  const [swapAndSendSelected, setSwapAndSendSelected] = useState<boolean>(false)
  const [toAnotherAddress, setToAnotherAddress] = useState<string>('')
  const [userConfirmedAddress, setUserConfirmedAddress] =
    useState<boolean>(false)
  const [useDirectRoute, setUseDirectRoute] = useState<boolean>(false)
  const [slippageTolerance, setSlippageTolerance] = useState<string>('0.5')
  const [quoteUnion, setQuoteUnion] = useState<
    BraveWallet.SwapQuoteUnion | undefined
  >(undefined)
  const [quoteErrorUnion, setQuoteErrorUnion] = useState<
    BraveWallet.SwapErrorUnion | undefined
  >(undefined)
  const [backendError, setBackendError] = useState<string | undefined>('')
  const [abortController, setAbortController] = useState<
    AbortController | undefined
  >(undefined)
  const [isFetchingQuote, setIsFetchingQuote] = useState<boolean>(false)
  const [swapFees, setSwapFees] = useState<BraveWallet.SwapFees | undefined>(
    undefined,
  )
  const [selectedSwapSendAccount, setSelectedSwapSendAccount] = useState<
    AccountInfoEntity | undefined
  >(undefined)
  const [timeUntilNextQuote, setTimeUntilNextQuote] = useState<
    number | undefined
  >(undefined)
  const [selectedProvider, setSelectedProvider] =
    useState<BraveWallet.SwapProvider>(BraveWallet.SwapProvider.kAuto)
  const pickedRouteKey = useRef<string | undefined>(undefined)
  const [selectedQuoteOptionId, setSelectedQuoteOptionId] = useState<
    string | undefined
  >(undefined)
  const [isSubmittingSwap, setIsSubmittingSwap] = useState<boolean>(false)

  // Mutations
  const [generateSwapQuote] = useGenerateSwapQuoteMutation()

  // Memos
  const fromNetwork = useMemo(() => {
    if (!supportedNetworks?.length) {
      return
    }
    return supportedNetworks.find(
      (network) => network.chainId === fromChainIdFromParams,
    )
  }, [supportedNetworks, fromChainIdFromParams])

  const toNetwork = useMemo(() => {
    if (!supportedNetworks?.length || !toAccountId) {
      return
    }
    return supportedNetworks.find(
      (network) =>
        network.chainId === query.get('toChainId')
        && network.coin === toAccountId.coin,
    )
  }, [supportedNetworks, toAccountId, query])

  const fromToken = useMemo(() => {
    if (!fromContractOrSymbolFromParams || !fromNetwork) {
      return
    }

    const fromZcashTokenTypeParam = Number(
      query.get('fromZcashTokenType') ?? BraveWallet.ZCashTokenType.kNone,
    ) as BraveWallet.ZCashTokenType
    return getTokenFromParam(
      fromContractOrSymbolFromParams,
      fromNetwork,
      fullTokenList,
      fromZcashTokenTypeParam,
    )
  }, [fullTokenList, fromContractOrSymbolFromParams, fromNetwork, query])

  const effectiveFromAccountAddress = useMemo(() => {
    if (
      fromToken
      && isShieldedToken(fromToken)
      && fromZCashAccountInfo?.orchardAddress
    ) {
      return fromZCashAccountInfo.orchardAddress
    }
    return fromAccountAddress
  }, [fromToken, fromZCashAccountInfo, fromAccountAddress])

  const needsShieldedFromAddressResolution = useMemo(() => {
    return (
      fromToken
      && isShieldedToken(fromToken)
      && fromAccount?.accountId.coin === BraveWallet.CoinType.ZEC
      && !fromZCashAccountInfo?.orchardAddress
    )
  }, [fromToken, fromAccount, fromZCashAccountInfo])

  const toToken = useMemo(() => {
    const contractOrSymbol = query.get('toToken')
    if (!contractOrSymbol || !toNetwork) {
      return
    }

    const toZcashTokenTypeParam = Number(
      query.get('toZcashTokenType') ?? BraveWallet.ZCashTokenType.kNone,
    ) as BraveWallet.ZCashTokenType
    return getTokenFromParam(
      contractOrSymbol,
      toNetwork,
      fullTokenList,
      toZcashTokenTypeParam,
    )
  }, [fullTokenList, query, toNetwork])

  const effectiveToAccountAddress = useMemo(() => {
    if (
      toToken
      && isShieldedToken(toToken)
      && toZCashAccountInfo?.orchardAddress
    ) {
      return toZCashAccountInfo.orchardAddress
    }
    return toAccountAddress
  }, [toToken, toZCashAccountInfo, toAccountAddress])

  const needsShieldedToAddressResolution = useMemo(() => {
    return (
      toToken
      && isShieldedToken(toToken)
      && toAccountId?.coin === BraveWallet.CoinType.ZEC
      && !toZCashAccountInfo?.orchardAddress
    )
  }, [toToken, toAccountId, toZCashAccountInfo])

  const needsAddressResolution = useMemo(() => {
    return (
      needsBaseAddressResolution
      || needsShieldedFromAddressResolution
      || needsShieldedToAddressResolution
    )
  }, [
    needsBaseAddressResolution,
    needsShieldedFromAddressResolution,
    needsShieldedToAddressResolution,
  ])

  const nativeAsset = useMemo(
    () => makeNetworkAsset(fromNetwork),
    [fromNetwork],
  )

  const { data: tokenBalancesRegistry, isLoading: isLoadingBalances } =
    useScopedBalanceUpdater(
      fromAccount && fromNetwork && fromToken && nativeAsset
        ? {
            network: fromNetwork,
            accounts: [fromAccount],
            tokens:
              isNativeAsset(fromToken) && !isShieldedToken(fromToken)
                ? [nativeAsset]
                : [nativeAsset, fromToken],
          }
        : skipToken,
    )

  const tokenPriceRequests = useMemo(
    () => getPriceRequestsForTokens([nativeAsset, fromToken, toToken]),
    [nativeAsset, fromToken, toToken],
  )

  const { data: spotPrices = [] } = useGetTokenSpotPricesQuery(
    tokenPriceRequests.length && defaultFiatCurrency
      ? { requests: tokenPriceRequests, vsCurrency: defaultFiatCurrency }
      : skipToken,
    querySubscriptionOptions60s,
  )

  const quoteOptions = useMemo(() => {
    if (
      !fromNetwork
      || !fromToken
      || !toToken
      || !quoteUnion
      || !spotPrices
      || !defaultFiatCurrency
    ) {
      return []
    }

    if (quoteUnion.gate3Quote) {
      return getGate3QuoteOptions({
        quote: quoteUnion.gate3Quote,
        fromToken,
        toToken,
        fromNetwork,
        spotPrices,
        defaultFiatCurrency,
      })
    }

    return []
  }, [
    fromNetwork,
    fromToken,
    toToken,
    quoteUnion,
    spotPrices,
    defaultFiatCurrency,
  ])

  const swapProviderHookParams: SwapParams = useMemo(() => {
    return {
      fromNetwork,
      fromAccount,
      fromToken,
      fromAmount: editingFromOrToAmount === 'from' ? fromAmount : '',
      toAccountId: toAccountId,
      toToken,
      toAmount: editingFromOrToAmount === 'to' ? toAmount : '',
      slippageTolerance,
      fromAccountAddress: effectiveFromAccountAddress,
      toAccountAddress: effectiveToAccountAddress,
      needsAddressResolution,
    }
  }, [
    fromNetwork,
    fromAccount,
    fromToken,
    editingFromOrToAmount,
    fromAmount,
    toAccountId,
    toToken,
    toAmount,
    slippageTolerance,
    effectiveFromAccountAddress,
    effectiveToAccountAddress,
    needsAddressResolution,
  ])

  const needsAccountSelected =
    fromAccountIdFromParams === undefined
    && fromContractOrSymbolFromParams !== undefined
    && fromChainIdFromParams !== undefined

  const gate3 = useGate3(swapProviderHookParams)
  const { gaslessSwap, prepareGaslessSwap, closeGaslessSwap } = useGaslessSwap(
    swapProviderHookParams,
  )
  const { approveSpendAllowance, checkAllowance, hasAllowance } =
    useTokenAllowance()

  const reset = useCallback(() => {
    pickedRouteKey.current = undefined
    setQuoteUnion(undefined)
    setQuoteErrorUnion(undefined)
    setBackendError(undefined)
    setIsFetchingQuote(false)
    setSwapFees(undefined)
    setTimeUntilNextQuote(undefined)
    setSelectedQuoteOptionId(undefined)
    if (abortController) {
      abortController.abort()
    }
  }, [abortController])

  const onSelectQuoteOption = useCallback(
    (id?: string) => {
      const option = id
        ? quoteOptions.find((option) => option.id === id)
        : quoteOptions[0]
      if (!option) {
        return
      }

      const route = quoteUnion?.gate3Quote?.routes.find(
        (route) => route.id === option.id,
      )
      pickedRouteKey.current = route && getGate3RouteKey(route)
      setSelectedQuoteOptionId(id)
      setToAmount(option.toAmount.format(6))
    },
    [quoteOptions, quoteUnion],
  )

  const fromAssetBalance = useMemo(
    () =>
      fromToken
      && getAssetBalance(fromToken, fromAccount, tokenBalancesRegistry),
    [fromToken, fromAccount, tokenBalancesRegistry],
  )
  const nativeAssetBalance = useMemo(
    () =>
      nativeAsset
      && getAssetBalance(nativeAsset, fromAccount, tokenBalancesRegistry),
    [nativeAsset, fromAccount, tokenBalancesRegistry],
  )

  // Shielded ZEC pays its fee itself and not from the transparent balance.
  const feeAssetBalance = fromToken?.contractAddress
    ? nativeAssetBalance
    : fromAssetBalance

  const handleQuoteRefreshInternal = useCallback(
    async (overrides: SwapParamsOverrides) => {
      const effectiveToAccountId = overrides.toAccountId ?? toAccountId
      if (
        !fromAccount
        || !effectiveToAccountId
        || !fromNetwork
        || !fromAssetBalance
      ) {
        return
      }

      const params = {
        fromAmount:
          overrides.fromAmount === undefined
            ? fromAmount
            : overrides.fromAmount,
        toAmount:
          overrides.toAmount === undefined ? toAmount : overrides.toAmount,
        fromToken: overrides.fromToken || fromToken,
        toToken: overrides.toToken || toToken,
        toAccountId: effectiveToAccountId,
        editingFromOrToAmount,
        provider:
          overrides.provider === undefined
            ? selectedProvider
            : overrides.provider,
        slippage: overrides.slippage ?? slippageTolerance,
      }

      if (params.fromAmount && !params.toAmount) {
        params.editingFromOrToAmount = 'from'
      } else if (params.toAmount && !params.fromAmount) {
        params.editingFromOrToAmount = 'to'
      }

      if (!params.fromToken || !params.toToken) {
        return
      }

      const fromAmountWrapped = new Amount(params.fromAmount)
      const toAmountWrapped = new Amount(params.toAmount)
      const isFromAmountEmpty =
        fromAmountWrapped.isZero()
        || fromAmountWrapped.isNaN()
        || fromAmountWrapped.isUndefined()
      const isToAmountEmpty =
        toAmountWrapped.isZero()
        || toAmountWrapped.isNaN()
        || toAmountWrapped.isUndefined()

      if (isFromAmountEmpty && isToAmountEmpty) {
        reset()
        return
      }

      // For UTXO accounts (like BTC), wait for the receive addresses to be
      // fetched.
      if (needsAddressResolution) {
        return
      }

      const controller = new AbortController()
      setAbortController(controller)
      setIsFetchingQuote(true)
      setQuoteErrorUnion(undefined)
      setBackendError(undefined)

      let quoteResponse
      try {
        quoteResponse = await generateSwapQuote({
          fromAccountId: {
            ...fromAccount.accountId,
            // Use fetched address for UTXO accounts where address field is empty.
            // For shielded ZEC, this will be the orchard address for correct
            // refund routing.
            address:
              fromAccount.accountId.address
              || effectiveFromAccountAddress
              || '',
          },
          fromChainId: params.fromToken.chainId,
          fromAmount:
            params.editingFromOrToAmount === 'from' && params.fromAmount
              ? new Amount(params.fromAmount)
                  .multiplyByDecimals(params.fromToken.decimals)
                  .format()
              : '',
          fromToken: params.fromToken.contractAddress,
          toAccountId: params.toAccountId && {
            ...params.toAccountId,
            // Use fetched address for UTXO accounts where address field is empty
            address:
              params.toAccountId.address || effectiveToAccountAddress || '',
          },
          toChainId: params.toToken.chainId,
          toAmount:
            params.editingFromOrToAmount === 'to' && params.toAmount
              ? new Amount(params.toAmount)
                  .multiplyByDecimals(params.toToken.decimals)
                  .format()
              : '',
          toToken: params.toToken.contractAddress,
          slippagePercentage: params.slippage,
          routePriority: BraveWallet.RoutePriority.kCheapest,
          provider: params.provider,
        }).unwrap()
      } catch (e) {
        setIsFetchingQuote(false)
        console.error(`generateSwapQuote failed: ${e}`)
      }

      if (controller.signal.aborted) {
        setIsFetchingQuote(false)
        setAbortController(undefined)
        return
      }

      if (quoteResponse?.error) {
        console.error('Swap quote error:', quoteResponse.error)
        setQuoteErrorUnion(quoteResponse.error)
      }

      if (quoteResponse?.errorString) {
        console.error('Swap backend error:', quoteResponse.errorString)
        setBackendError(quoteResponse.errorString)
      }

      if (quoteResponse?.response) {
        setQuoteUnion(quoteResponse.response)

        if (quoteResponse.response.gate3Quote) {
          const { routes } = quoteResponse.response.gate3Quote

          const route =
            routes.find(
              (route) => getGate3RouteKey(route) === pickedRouteKey.current,
            ) ?? getDefaultGate3Route(routes, feeAssetBalance)

          if (!route) {
            setIsFetchingQuote(false)
            setTimeUntilNextQuote(30000)
            return
          }
          setSelectedQuoteOptionId(route.id)

          if (params.editingFromOrToAmount === 'from') {
            setToAmount(
              getGate3ToAmount({
                route,
                toToken: params.toToken,
              }).format(6),
            )
          } else {
            setFromAmount(
              getGate3FromAmount({
                route,
                fromToken: params.fromToken,
              }).format(6),
            )
          }

          // Check allowance for EVM tokens that require it
          if (
            route.requiresTokenAllowance
            && params.fromToken.coin === BraveWallet.CoinType.ETH
            && route.depositAddress
          ) {
            await checkAllowance({
              account: fromAccount,
              spendAmount: fromAssetBalance.format(),
              spenderAddress: route.depositAddress,
              token: params.fromToken,
            })
          }
        }
      }

      if (quoteResponse?.fees) {
        setSwapFees(quoteResponse?.fees)
      }

      setIsFetchingQuote(false)
      setAbortController(undefined)
      setTimeUntilNextQuote(30000)
    },
    [
      fromAccount,
      effectiveFromAccountAddress,
      toAccountId,
      effectiveToAccountAddress,
      needsAddressResolution,
      fromNetwork,
      fromAmount,
      toAmount,
      fromToken,
      toToken,
      fromAssetBalance,
      feeAssetBalance,
      editingFromOrToAmount,
      reset,
      generateSwapQuote,
      slippageTolerance,
      checkAllowance,
      selectedProvider,
    ],
  )

  const handleQuoteRefresh = useDebouncedCallback(
    async (overrides: SwapParamsOverrides) => {
      await handleQuoteRefreshInternal(overrides)
    },
    700,
  )

  const saveFromAmount = useCallback(
    (fromAmount?: string) => {
      if (fromAmount !== history.location.state?.fromAmount) {
        history.replace({ ...history.location, state: { fromAmount } })
      }
    },
    [history],
  )

  const clearForm = useCallback(() => {
    saveFromAmount(undefined)
    setFromAmount('')
    setToAmount('')
    reset()
    // Replaces a waiting refresh, which would bring back the old amounts.
    handleQuoteRefresh({ fromAmount: '', toAmount: '' })
  }, [handleQuoteRefresh, reset, saveFromAmount])

  // Changing the From amount does the following:
  //  - Set the fromAmount field.
  //  - Clear the toAmount field.
  //  - Refresh quotes based on the new fromAmount, with debouncing.
  const handleOnSetFromAmount = useCallback(
    async (value: string) => {
      if (Amount.isNegativeOrPaddedZeroAmount(value)) {
        return
      }
      saveFromAmount(undefined)
      setFromAmount(value)
      setEditingFromOrToAmount('from')
      if (!value) {
        setToAmount('')
      }

      await handleQuoteRefresh({
        fromAmount: value,
        toAmount: '',
      })
    },
    [handleQuoteRefresh, saveFromAmount],
  )

  // Changing the To amount does the following:
  //  - Set the toAmount field.
  //  - Clear the fromAmount field.
  //  - Refresh quotes based on the new toAmount, with debouncing.
  const handleOnSetToAmount = useCallback(
    async (value: string) => {
      if (Amount.isNegativeOrPaddedZeroAmount(value)) {
        return
      }
      saveFromAmount(undefined)
      setToAmount(value)
      setEditingFromOrToAmount('to')
      if (!value) {
        setFromAmount('')
      }

      await handleQuoteRefresh({
        fromAmount: '',
        toAmount: value,
      })
    },
    [handleQuoteRefresh, saveFromAmount],
  )

  const onClickFlipSwapTokens = useCallback(async () => {
    if (!fromAccount || !toAccount || !fromToken || !toToken) {
      return
    }

    // After flip: newFrom = oldTo, newTo = oldFrom
    // Route type based on whether these are same network
    const isSameNetwork = toToken.chainId === fromToken.chainId
    const routeType = isSameNetwork ? 'swap' : 'bridge'

    // Check coin compatibility for the flipped positions:
    // - toAccount becomes new fromAccount, must be able to hold toToken (new fromToken)
    // - fromAccount becomes new toAccount, must be able to hold fromToken (new toToken)
    if (
      toAccount.accountId.coin !== toToken.coin
      || fromAccount.accountId.coin !== fromToken.coin
    ) {
      // Incompatible coins - clear params
      history.replace(
        routeType === 'bridge' ? WalletRoutes.Bridge : WalletRoutes.Swap,
      )
    } else {
      history.replace(
        makeSwapOrBridgeRoute({
          fromToken: toToken,
          fromAccount: toAccount,
          toToken: fromToken,
          toAccountId: fromAccount.accountId,
          routeType,
        }),
      )
    }
    await handleOnSetFromAmount('')
  }, [
    fromAccount,
    toAccount,
    fromToken,
    toToken,
    handleOnSetFromAmount,
    history,
  ])

  // Changing the To asset does the following:
  //  1. Update toToken right away.
  //  2. Reset toAmount.
  //  3. Reset the previously displayed quote, if any.
  //  4. Fetch new quotes using fromAmount and fromToken, if set. Do NOT use
  //     debouncing.
  //  5. Fetch spot price.
  const onSelectToToken = useCallback(
    async (
      token: BraveWallet.BlockchainToken,
      account?: BraveWallet.AccountInfo,
    ) => {
      if (!fromToken || !fromAccount) {
        return
      }
      setEditingFromOrToAmount('from')

      // Dynamic route type: same network = swap, different network = bridge
      const isSameNetwork = fromToken.chainId === token.chainId
      const routeType = isSameNetwork ? 'swap' : 'bridge'

      history.replace(
        makeSwapOrBridgeRoute({
          fromToken,
          fromAccount,
          toToken: token,
          toAccountId: account?.accountId,
          routeType,
        }),
      )
      setSelectingFromOrTo(undefined)
      setToAmount('')

      reset()
      await handleQuoteRefreshInternal({
        toToken: token,
        toAmount: '',
        toAccountId: account?.accountId,
      })
    },
    [fromToken, fromAccount, history, reset, handleQuoteRefreshInternal],
  )

  // Changing the From asset does the following:
  //  1. Reset both fromAmount and toAmount.
  //  2. Reset the previously displayed quote, if any.
  //  3. Refresh balance for the new fromToken.
  //  4. Refresh spot price.
  const onSelectFromToken = useCallback(
    async (
      token: BraveWallet.BlockchainToken,
      account?: BraveWallet.AccountInfo,
    ) => {
      if (!account) {
        return
      }
      setEditingFromOrToAmount('from')

      // Dynamic route type based on whether toToken exists and network comparison
      // If no toToken, preserve current mode (stay on bridge if already on bridge)
      // If toToken exists: same network = swap, different network = bridge
      let routeType: 'swap' | 'bridge'
      if (toToken) {
        routeType = toToken.chainId !== token.chainId ? 'bridge' : 'swap'
      } else {
        // No toToken yet, preserve current mode
        routeType = isBridge ? 'bridge' : 'swap'
      }

      history.replace(
        makeSwapOrBridgeRoute({
          fromToken: token,
          fromAccount: account,
          toToken,
          toAccountId,
          routeType,
        }),
      )
      setSelectingFromOrTo(undefined)
      setFromAmount('')
      setToAmount('')
      reset()
    },
    [toToken, reset, history, toAccountId, isBridge],
  )

  const onSetSelectedSwapAndSendOption = useCallback((value: string) => {
    if (value === 'to-account') {
      setToAnotherAddress('')
    }
    setSelectedSwapAndSendOption(value)
  }, [])

  const handleOnSetToAnotherAddress = useCallback((value: string) => {
    setToAnotherAddress(value)
  }, [])

  const onCheckUserConfirmedAddress = useCallback(
    (id: string, checked: boolean) => {
      setUserConfirmedAddress(checked)
    },
    [],
  )

  const onChangeRecipient = useCallback(
    async (address: string, account?: BraveWallet.AccountInfo) => {
      if (!fromToken || !fromAccount || !toToken) {
        return
      }
      history.replace(
        makeSwapOrBridgeRoute({
          fromToken,
          fromAccount,
          toToken: toToken,
          toAccountId: account?.accountId,
          routeType: isBridge ? 'bridge' : 'swap',
        }),
      )

      // Refresh quote with the new recipient account
      await handleQuoteRefreshInternal({
        toAccountId: account?.accountId,
      })
    },
    [
      fromToken,
      toToken,
      fromAccount,
      history,
      isBridge,
      handleQuoteRefreshInternal,
    ],
  )

  // Memos
  const fiatValue = useMemo(() => {
    if (!fromAmount || !fromToken || !spotPrices || !defaultFiatCurrency) {
      return
    }

    const price = getTokenPriceAmountFromRegistry(spotPrices, fromToken)
    return new Amount(fromAmount).times(price).formatAsFiat(defaultFiatCurrency)
  }, [fromAmount, fromToken, spotPrices, defaultFiatCurrency])

  const selectedQuoteOption =
    quoteOptions.find(({ id }) => id === selectedQuoteOptionId)
    ?? quoteOptions[0]

  // In the smallest unit, like the balances it is compared with.
  const feesWrapped = useMemo(() => {
    if (selectedQuoteOption && nativeAsset) {
      return selectedQuoteOption.networkFee.multiplyByDecimals(
        nativeAsset.decimals,
      )
    }

    return Amount.zero()
  }, [selectedQuoteOption, nativeAsset])

  const availableProvidersForSwap = useMemo(() => {
    // If no tokens are selected, we cannot reliably determine the available
    // providers.
    if (!fromToken && !toToken) {
      return [BraveWallet.SwapProvider.kAuto]
    }

    const providerCoins = isBridge ? bridgeProviderCoins : swapProviderCoins
    const providers: BraveWallet.SwapProvider[] = [
      BraveWallet.SwapProvider.kAuto,
    ]

    for (const [provider, coins] of providerCoins) {
      const fromSupported = fromToken ? coins.includes(fromToken.coin) : true
      const toSupported = toToken ? coins.includes(toToken.coin) : true
      const canSwap =
        provider !== BraveWallet.SwapProvider.kGasless
        || (fromToken
          && (!fromAccount || !isHardwareAccount(fromAccount.accountId))
          && isGaslessSwapPair({
            fromChainId: fromToken.chainId,
            fromToken: fromToken.contractAddress,
            toChainId: toToken?.chainId ?? fromToken.chainId,
          }))
      if (fromSupported && toSupported && canSwap) {
        providers.push(provider)
      }
    }

    return providers
  }, [isBridge, fromAccount, fromToken, toToken])

  const swapValidationError: SwapValidationErrorType | undefined =
    useMemo(() => {
      // Display error if provider is not supported for a swap.
      if (!availableProvidersForSwap.includes(selectedProvider)) {
        return 'providerNotSupported'
      }

      // No validation to perform when From and To amounts
      // are empty, since quote is not fetched.
      if (!fromAmount && !toAmount) {
        return
      }

      if (
        fromToken
        && fromAmount
        && hasDecimalsOverflow(fromAmount, fromToken)
      ) {
        return 'fromAmountDecimalsOverflow'
      }

      if (toToken && toAmount && hasDecimalsOverflow(toAmount, toToken)) {
        return 'toAmountDecimalsOverflow'
      }

      // No balance-based validations to perform when FROM/native balances
      // have not been fetched yet.
      if (!fromAssetBalance || !feeAssetBalance) {
        return
      }

      if (!fromToken) {
        return
      }

      // No quote-based validations to perform when backend error is set.
      if (backendError) {
        return 'unknownError'
      }

      // Gate3 specific validations
      if (quoteErrorUnion?.gate3Error) {
        if (
          quoteErrorUnion.gate3Error.kind
          === BraveWallet.Gate3SwapErrorKind.kInsufficientLiquidity
        ) {
          return 'insufficientLiquidity'
        }

        if (
          quoteErrorUnion.gate3Error.kind
          === BraveWallet.Gate3SwapErrorKind.kAmountTooLow
        ) {
          return 'amountTooLow'
        }

        if (
          quoteErrorUnion.gate3Error.kind
          === BraveWallet.Gate3SwapErrorKind.kUnsupportedNetwork
        ) {
          return 'unsupportedNetwork'
        }

        if (
          quoteErrorUnion.gate3Error.kind
          === BraveWallet.Gate3SwapErrorKind.kUnsupportedTokens
        ) {
          return 'unsupportedTokens'
        }

        if (
          quoteErrorUnion.gate3Error.kind
          === BraveWallet.Gate3SwapErrorKind.kInvalidRequest
        ) {
          return 'invalidRequest'
        }

        return 'unknownError'
      }

      if (quoteUnion?.gate3Quote?.routes.length === 0) {
        return 'insufficientLiquidity'
      }

      const fromAmountWeiWrapped = new Amount(fromAmount).multiplyByDecimals(
        fromToken.decimals,
      )
      if (fromAmountWeiWrapped.gt(fromAssetBalance)) {
        return 'insufficientBalance'
      }

      if (feesWrapped.gt(feeAssetBalance)) {
        return 'insufficientFundsForGas'
      }

      if (
        !fromToken.contractAddress
        && fromAmountWeiWrapped.plus(feesWrapped).gt(fromAssetBalance)
      ) {
        return 'insufficientFundsForGas'
      }

      // Gate3 EVM allowance check
      if (quoteUnion?.gate3Quote) {
        const route = selectedQuoteOptionId
          ? quoteUnion.gate3Quote.routes.find(
              (r) => r.id === selectedQuoteOptionId,
            ) || quoteUnion.gate3Quote.routes[0]
          : quoteUnion.gate3Quote.routes[0]

        if (
          route?.requiresTokenAllowance
          && fromToken.coin === BraveWallet.CoinType.ETH
          && fromToken.contractAddress
          && !hasAllowance
        ) {
          return 'insufficientAllowance'
        }
      }

      return undefined
    }, [
      fromAmount,
      toAmount,
      fromToken,
      toToken,
      fromAssetBalance,
      feeAssetBalance,
      feesWrapped,
      quoteUnion?.gate3Quote,
      hasAllowance,
      quoteErrorUnion,
      backendError,
      selectedProvider,
      availableProvidersForSwap,
      selectedQuoteOptionId,
    ])

  const onSubmit = useCallback(async () => {
    if (
      !quoteUnion
      || !fromAccount
      || !fromNetwork
      || !fromToken
      || !fromAssetBalance
    ) {
      return
    }

    setIsSubmittingSwap(true)

    if (quoteUnion.gate3Quote) {
      const route = selectedQuoteOptionId
        ? quoteUnion.gate3Quote.routes.find(
            (route) => route.id === selectedQuoteOptionId,
          ) || quoteUnion.gate3Quote.routes[0]
        : quoteUnion.gate3Quote.routes[0]

      if (!route) {
        setIsSubmittingSwap(false)
        return
      }

      if (route.provider === BraveWallet.SwapProvider.kGasless) {
        const error = await prepareGaslessSwap(route)
        if (error) {
          setQuoteErrorUnion(error)
        }
        setIsSubmittingSwap(false)
        return
      }

      // Check if we need to approve allowance first
      if (
        route.requiresTokenAllowance
        && fromToken.coin === BraveWallet.CoinType.ETH
        && !hasAllowance
      ) {
        if (route.depositAddress) {
          saveFromAmount(fromAmount)
          await approveSpendAllowance({
            account: fromAccount,
            network: fromNetwork,
            spenderAddress: route.depositAddress,
            token: fromToken,
            spendAmount: fromAssetBalance.format(),
          })
        }
      } else {
        const error = await gate3.exchange(route)
        if (error) {
          console.log('gate3.exchange error', error.gate3Error)
          setQuoteErrorUnion(error)
        } else {
          clearForm()
        }
      }
    }

    setIsSubmittingSwap(false)
  }, [
    selectedQuoteOptionId,
    quoteUnion,
    fromAccount,
    fromNetwork,
    fromToken,
    fromAssetBalance,
    hasAllowance,
    clearForm,
    approveSpendAllowance,
    gate3,
    prepareGaslessSwap,
    saveFromAmount,
    fromAmount,
  ])

  const onChangeSwapProvider = useCallback(
    async (provider: BraveWallet.SwapProvider) => {
      setSelectedProvider(provider)
      pickedRouteKey.current = undefined
      setQuoteErrorUnion(undefined)
      setBackendError(undefined)
      setQuoteUnion(undefined)
      setSelectedQuoteOptionId(undefined)
      await handleQuoteRefreshInternal({
        provider,
      })
    },
    [handleQuoteRefreshInternal],
  )

  const onChangeSlippageTolerance = useCallback(
    async (slippage: string) => {
      setSlippageTolerance(slippage)
      await handleQuoteRefreshInternal({
        slippage,
      })
    },
    [handleQuoteRefreshInternal],
  )

  const submitButtonText = useMemo(() => {
    if (isFetchingQuote) {
      return getLocale(S.BRAVE_WALLET_FETCHING_QUOTE)
    }

    const defaultText = isBridge
      ? getLocale(S.BRAVE_WALLET_REVIEW_BRIDGE)
      : getLocale(S.BRAVE_WALLET_REVIEW_SWAP)

    if (!fromToken || !fromNetwork) {
      return defaultText
    }

    if (swapValidationError === 'insufficientBalance') {
      return getLocale(S.BRAVE_SWAP_INSUFFICIENT_BALANCE).replace(
        '$1',
        fromToken.symbol,
      )
    }

    if (swapValidationError === 'insufficientFundsForGas') {
      return getLocale(S.BRAVE_SWAP_INSUFFICIENT_BALANCE).replace(
        '$1',
        fromNetwork.symbol,
      )
    }

    if (
      fromNetwork.coin === BraveWallet.CoinType.ETH
      && swapValidationError === 'insufficientAllowance'
    ) {
      return getLocale(S.BRAVE_SWAP_APPROVE_TOKEN).replace(
        '$1',
        fromToken.symbol,
      )
    }

    if (swapValidationError === 'insufficientLiquidity') {
      return getLocale(S.BRAVE_SWAP_INSUFFICIENT_LIQUIDITY)
    }

    if (swapValidationError === 'amountTooLow') {
      return getLocale(S.BRAVE_SWAP_AMOUNT_TOO_LOW)
    }

    if (swapValidationError === 'unsupportedNetwork') {
      return getLocale(S.BRAVE_SWAP_UNSUPPORTED_NETWORK)
    }

    if (swapValidationError === 'unsupportedTokens') {
      return getLocale(S.BRAVE_SWAP_UNSUPPORTED_TOKENS)
    }

    if (swapValidationError === 'invalidRequest') {
      return getLocale(S.BRAVE_SWAP_INVALID_REQUEST)
    }

    if (swapValidationError === 'unknownError') {
      return getLocale(S.BRAVE_WALLET_SWAP_UNKNOWN_ERROR)
    }

    return defaultText
  }, [isBridge, fromToken, fromNetwork, swapValidationError, isFetchingQuote])

  const isSubmitButtonDisabled = useMemo(() => {
    return (
      !fromNetwork
      || !fromAccount
      || !networkSupportsAccount(fromNetwork, fromAccount.accountId)
      || !toNetwork
      // Prevent creating a swap transaction with stale parameters if fetching
      // of a new quote is in progress.
      || isFetchingQuote
      || isSubmittingSwap
      // For UTXO accounts (like BTC), wait for the receive addresses to be
      // fetched.
      || needsAddressResolution
      // If quote is not set, there's nothing to create the swap with, so Swap
      // button must be disabled.
      || quoteUnion === undefined
      // FROM/TO assets may be undefined during initialization of the swap
      // assets list.
      || fromToken === undefined
      || toToken === undefined
      // Amounts must be defined by the user, or populated from the swap quote,
      // for creating a transaction.
      || new Amount(toAmount).isUndefined()
      || new Amount(toAmount).isZero()
      || new Amount(fromAmount).isUndefined()
      || new Amount(fromAmount).isZero()
      // Disable Swap button if native asset balance has not been fetched yet,
      // to ensure insufficientFundsForGas error (if applicable) is accurate.
      || nativeAssetBalance === undefined
      // Disable Swap button if FROM asset balance has not been fetched yet,
      // to ensure insufficientBalance error (if applicable) is accurate.
      || fromAssetBalance === undefined
      // Unless the validation error is insufficientAllowance, in which case
      // the transaction is an ERC20Approve, Swap button must be disabled.
      || (swapValidationError
        && fromNetwork.coin === BraveWallet.CoinType.ETH
        && swapValidationError !== 'insufficientAllowance')
      || (swapValidationError && fromNetwork.coin !== BraveWallet.CoinType.ETH)
    )
  }, [
    fromNetwork,
    fromAccount,
    toNetwork,
    isFetchingQuote,
    needsAddressResolution,
    quoteUnion,
    fromToken,
    toToken,
    toAmount,
    fromAmount,
    nativeAssetBalance,
    fromAssetBalance,
    swapValidationError,
    isSubmittingSwap,
  ])

  const refreshQuote = useCallback(async () => {
    await handleQuoteRefresh({})
  }, [handleQuoteRefresh])

  useEffect(() => {
    const interval = setInterval(async () => {
      if (timeUntilNextQuote && timeUntilNextQuote !== 0) {
        setTimeUntilNextQuote(timeUntilNextQuote - 1000)
        return
      }
      if (!isFetchingQuote) {
        await refreshQuote()
      }
    }, 1000)
    return () => {
      clearInterval(interval)
    }
  }, [refreshQuote, timeUntilNextQuote, isFetchingQuote])

  useEffect(() => {
    // Reset selectedProvider to Auto if no tokens are selected
    if (!fromToken && !toToken) {
      setFromAmount('')
      setToAmount('')
      reset()
      setSelectedProvider(BraveWallet.SwapProvider.kAuto)
    }
  }, [fromToken, toToken, reset])

  // Bring back the amount after an approval. The next refresh gets its quote.
  const savedFromAmount = locationState?.fromAmount
  useEffect(() => {
    if (savedFromAmount && !fromAmount && !toAmount && fromToken && toToken) {
      setFromAmount(savedFromAmount)
    }
  }, [savedFromAmount, fromAmount, toAmount, fromToken, toToken])

  useEffect(() => {
    if (needsAccountSelected) {
      setSelectingFromOrTo('from')
    }
  }, [needsAccountSelected])

  return {
    fromAccount,
    fromToken,
    fromAmount,
    fromNetwork,
    toNetwork,
    toToken,
    toAmount,
    fromAssetBalance: fromAssetBalance || Amount.zero(),
    fiatValue,
    isFetchingQuote,
    quoteOptions,
    selectedQuoteOption,
    selectedQuoteOptionId,
    gaslessSwap,
    // An empty form can't start the same swap a second time.
    onSignGaslessSwap: clearForm,
    onCloseGaslessSwap: closeGaslessSwap,
    selectingFromOrTo,
    swapAndSendSelected,
    selectedSwapAndSendOption,
    selectedSwapSendAccount,
    toAnotherAddress,
    userConfirmedAddress,
    slippageTolerance,
    useDirectRoute,
    swapFees,
    onSelectFromToken,
    onSelectToToken,
    onSelectQuoteOption,
    setSelectingFromOrTo,
    handleOnSetFromAmount,
    handleOnSetToAmount,
    handleQuoteRefresh: refreshQuote,
    onClickFlipSwapTokens,
    setSwapAndSendSelected,
    handleOnSetToAnotherAddress,
    onCheckUserConfirmedAddress,
    onSetSelectedSwapAndSendOption,
    setSelectedSwapSendAccount,
    onChangeSlippageTolerance,
    setUseDirectRoute,
    onSubmit,
    onChangeRecipient,
    onChangeSwapProvider,
    submitButtonText,
    isSubmitButtonDisabled,
    swapValidationError,
    spotPrices,
    tokenBalancesRegistry,
    isLoadingBalances,
    isBridge,
    toAccount,
    timeUntilNextQuote,
    selectedProvider,
    availableProvidersForSwap,
    isSubmittingSwap,
    needsAccountSelected,
  }
}
export default useSwap
