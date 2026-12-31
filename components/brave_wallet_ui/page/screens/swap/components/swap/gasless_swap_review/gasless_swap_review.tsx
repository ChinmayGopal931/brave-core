// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'
import ProgressRing from '@brave/nala/react/progressRing'

// Types
import { BraveWallet } from '$wallet/constants/types'
import { GaslessSwap } from '$wallet/page/screens/swap/constants/types'

// Redux
import { useAppDispatch } from '$wallet/common/hooks/use-redux'

// Queries
import {
  useSubmitGaslessSwapMutation,
  walletApi,
} from '$wallet/common/slices/api.slice'
import {
  useAccountFromAddressQuery, //
} from '$wallet/common/slices/api.slice.extra'

// Hooks
import { useSwapStatusPolling } from '$wallet/page/screens/swap/hooks/useGate3SwapStatus'

// Utils
import { formatLocale, getLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'

// Components
import { SummaryRow } from '$wallet/components/shared/summary_row/summary_row'
import { TokenIcon } from '$wallet/components/shared/token_icon/token_icon'

// Styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import {
  Amounts,
  Details,
  Progress,
  StepIcon,
  StyledWrapper,
} from './gasless_swap_review.style'

const formatAmount = (
  amount: string,
  token: BraveWallet.BlockchainToken,
  significantDigits?: number,
) =>
  new Amount(amount)
    .divideByDecimals(token.decimals)
    .formatAsAsset(significantDigits, token.symbol)

const TokenAmount = (props: {
  title: string
  amount: string
  token: BraveWallet.BlockchainToken
}) => (
  <Column
    flex={1}
    gap='8px'
  >
    <TokenIcon token={props.token} />
    <Text
      variant='small.regular'
      textColor='secondary'
    >
      {props.title}
    </Text>
    <Text
      variant='large.semibold'
      textColor='primary'
    >
      {props.amount}
    </Text>
  </Column>
)

interface Props {
  swap: GaslessSwap
  onSign: () => void
  onClose: () => void
}

/** Shows what the user signs for a gasless swap and what becomes of it. */
export const GaslessSwapReview = ({ swap, onSign, onClose }: Props) => {
  const { fromToken, network, order, params, route, toToken } = swap

  // state
  const [txHash, setTxHash] = React.useState('')
  const [hasSubmitFailed, setHasSubmitFailed] = React.useState(false)
  const [hasExpired, setHasExpired] = React.useState(false)

  // queries
  const { account: recipient } = useAccountFromAddressQuery(order.recipient)
  const { data: swapStatus, isTerminal } = useSwapStatusPolling(
    txHash
      ? {
          routeId: route.id,
          txHash,
          sourceCoin: fromToken.coin,
          sourceChainId: fromToken.chainId,
          destinationCoin: toToken.coin,
          destinationChainId: toToken.chainId,
          depositAddress: '',
          depositMemo: undefined,
          provider: route.provider,
        }
      : undefined,
  )

  // mutations
  const [submitGaslessSwap, { isLoading: isSubmitting }] =
    useSubmitGaslessSwapMutation()
  const dispatch = useAppDispatch()

  // computed
  const isComplete =
    swapStatus?.response?.status === BraveWallet.Gate3SwapStatusCode.kSuccess
  const isFailed = hasSubmitFailed || (isTerminal && !isComplete)
  const isInProgress = isSubmitting || (!!txHash && !isTerminal)
  const canSign = !txHash && (isSubmitting || !hasExpired)
  const recipientName = recipient?.name ?? order.recipient
  const soldAmount = formatAmount(order.sellAmount, fromToken)
  const validUntil = Number(order.deadline) * 1000

  // methods
  const onSignAndSwap = async () => {
    setHasSubmitFailed(false)
    onSign()
    try {
      const result = await submitGaslessSwap({ params, route }).unwrap()
      if (!result.txHash) {
        throw new Error(result.error?.message || result.errorString)
      }
      setTxHash(result.txHash)
    } catch (error) {
      console.error(`Error submitting gasless swap: ${error}`)
      setHasSubmitFailed(true)
    }
  }

  // effects
  React.useEffect(() => {
    const timer = setTimeout(
      () => setHasExpired(true),
      Math.max(validUntil - Date.now(), 0),
    )
    return () => clearTimeout(timer)
  }, [validUntil])

  // The wallet doesn't send the transaction, so nothing else refreshes them.
  React.useEffect(() => {
    if (isTerminal || hasSubmitFailed) {
      dispatch(
        walletApi.util.invalidateTags([
          'TokenBalances',
          'TokenBalancesForChainId',
        ]),
      )
    }
  }, [dispatch, isTerminal, hasSubmitFailed])

  // render
  return (
    <StyledWrapper
      padding='0px 24px 24px 24px'
      maxHeight='calc(100vh - 40px)'
    >
      <Text
        variant='heading.h3'
        textColor='primary'
      >
        {getLocale(
          isComplete
            ? S.BRAVE_WALLET_SWAP_COMPLETE
            : isInProgress
              ? S.BRAVE_WALLET_SWAPPING
              : S.BRAVE_WALLET_REVIEW_SWAP,
        )}
      </Text>
      <Amounts>
        <TokenAmount
          title={getLocale(
            isComplete ? S.BRAVE_WALLET_YOU_PAID : S.BRAVE_WALLET_YOU_PAY,
          )}
          amount={soldAmount}
          token={fromToken}
        />
        {isInProgress ? (
          <Progress>
            <ProgressRing />
          </Progress>
        ) : (
          <StepIcon
            name={
              isComplete
                ? 'check-circle-filled'
                : isFailed
                  ? 'warning-triangle-filled'
                  : 'arrow-right'
            }
            color={isComplete ? 'success' : isFailed ? 'error' : 'default'}
          />
        )}
        <TokenAmount
          title={getLocale(
            isComplete
              ? S.BRAVE_WALLET_YOU_GOT_ABOUT
              : S.BRAVE_WALLET_YOU_GET_ABOUT,
          )}
          amount={formatAmount(route.destinationAmount, toToken, 6)}
          token={toToken}
        />
      </Amounts>
      <Details>
        <SummaryRow
          label={getLocale(S.BRAVE_WALLET_YOU_GET_AT_LEAST)}
          value={formatAmount(order.minBuyAmount, toToken)}
        />
        <SummaryRow
          label={getLocale(S.BRAVE_WALLET_NETWORK_FEE_PAID_FOR_YOU)}
          value={formatAmount(order.networkFee, fromToken)}
        />
        <SummaryRow
          label={getLocale(S.BRAVE_SWAP_BRAVE_FEE)}
          value={formatAmount(order.swapFee, fromToken)}
        />
        <SummaryRow
          label={getLocale(S.BRAVE_WALLET_RECIPIENT)}
          value={recipientName}
        />
      </Details>
      <Row
        padding='16px 0px'
        role='status'
      >
        {isFailed ? (
          <Alert type='error'>
            {getLocale(S.BRAVE_WALLET_GASLESS_SWAP_FAILED)}
          </Alert>
        ) : isComplete ? (
          <Alert type='success'>
            {formatLocale(S.BRAVE_WALLET_GASLESS_SWAP_COMPLETE, {
              $1: toToken.symbol,
              $2: recipientName,
              $3: network.symbol,
            })}
          </Alert>
        ) : txHash ? (
          <Alert type='info'>
            {formatLocale(S.BRAVE_WALLET_GASLESS_SWAP_PENDING, {
              $1: network.chainName,
            })}
          </Alert>
        ) : canSign ? (
          <Alert type='info'>
            {formatLocale(S.BRAVE_WALLET_GASLESS_SWAP_TERMS, {
              $1: network.symbol,
              $2: soldAmount,
              $3: new Date(validUntil).toLocaleTimeString(undefined, {
                hour: '2-digit',
                minute: '2-digit',
              }),
            })}
          </Alert>
        ) : (
          <Alert type='warning'>
            {getLocale(S.BRAVE_WALLET_GASLESS_SWAP_EXPIRED)}
          </Alert>
        )}
      </Row>
      <Row gap='16px'>
        <Button
          kind={canSign ? 'outline' : 'filled'}
          size='large'
          isDisabled={isSubmitting}
          onClick={onClose}
        >
          {getLocale(
            canSign
              ? S.BRAVE_WALLET_BUTTON_CANCEL
              : S.BRAVE_WALLET_BUTTON_CLOSE,
          )}
        </Button>
        {canSign && (
          <Button
            size='large'
            isLoading={isSubmitting}
            onClick={onSignAndSwap}
          >
            {getLocale(S.BRAVE_WALLET_SIGN_AND_SWAP)}
          </Button>
        )}
      </Row>
    </StyledWrapper>
  )
}
