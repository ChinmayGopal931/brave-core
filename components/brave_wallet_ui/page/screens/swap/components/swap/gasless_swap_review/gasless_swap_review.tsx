// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'
import Tooltip from '@brave/nala/react/tooltip'
import ProgressRing from '@brave/nala/react/progressRing'

// Types
import { LOCAL_STORAGE_KEYS } from '$wallet/common/constants/local-storage-keys'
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
import { useSyncedLocalStorage } from '$wallet/common/hooks/use_local_storage'
import { useSwapStatusPolling } from '$wallet/page/screens/swap/hooks/useGate3SwapStatus'

// Utils
import { formatLocale, getLocale } from '$web-common/locale'
import { reduceAddress } from '$wallet/utils/reduce-address'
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

// A closed panel can lose the reply from the relayer. Save only the identifiers
// needed to ask for status, never a signable order or account details.
interface GaslessReceipt {
  routeId: string
  txHash: string
}

const useReceipts = () =>
  useSyncedLocalStorage<GaslessReceipt[]>(
    LOCAL_STORAGE_KEYS.PENDING_GASLESS_SWAPS,
    [],
  )

const useGaslessStatus = (receipt?: GaslessReceipt) => {
  const dispatch = useAppDispatch()
  const { currentData, isTerminal, isError } = useSwapStatusPolling(
    receipt
      ? {
          routeId: receipt.routeId,
          txHash: receipt.txHash,
          sourceCoin: BraveWallet.CoinType.ETH,
          sourceChainId: BraveWallet.MAINNET_CHAIN_ID,
          destinationCoin: BraveWallet.CoinType.ETH,
          destinationChainId: BraveWallet.MAINNET_CHAIN_ID,
          depositAddress: '',
          depositMemo: undefined,
          provider: BraveWallet.SwapProvider.kGasless,
        }
      : undefined,
  )
  const status = currentData?.response?.status
  const isComplete = status === BraveWallet.Gate3SwapStatusCode.kSuccess
  const isUnavailable = isError || currentData?.response === null

  // The relayer sends the transaction, so nothing else refreshes balances.
  React.useEffect(() => {
    if (isTerminal || isUnavailable) {
      dispatch(
        walletApi.util.invalidateTags([
          'TokenBalances',
          'TokenBalancesForChainId',
        ]),
      )
    }
  }, [dispatch, isTerminal, isUnavailable])

  return { isTerminal, isComplete, isUnavailable, status }
}

const GaslessStatus = ({
  receipt,
  onDismiss,
}: {
  receipt: GaslessReceipt
  onDismiss: () => void
}) => {
  const { isComplete, isTerminal, isUnavailable } = useGaslessStatus(receipt)
  const id = receipt.txHash || receipt.routeId
  const failed = isTerminal && !isComplete
  return (
    <Alert
      type={
        isComplete
          ? 'success'
          : failed
            ? 'error'
            : isUnavailable
              ? 'warning'
              : 'info'
      }
    >
      {getLocale(
        isComplete
          ? S.BRAVE_WALLET_SWAP_COMPLETE
          : failed || isUnavailable
            ? S.BRAVE_WALLET_GASLESS_SWAP_FAILED
            : S.BRAVE_WALLET_SWAPPING,
      )}{' '}
      <Tooltip text={id}>{id.length > 14 ? reduceAddress(id) : id}</Tooltip>
      {(isTerminal || isUnavailable) && (
        <Button
          slot='actions'
          kind='plain-faint'
          size='small'
          onClick={onDismiss}
        >
          {getLocale(S.BRAVE_WALLET_BUTTON_CLOSE)}
        </Button>
      )}
    </Alert>
  )
}

/** Resume polling when the user returns to Swap, even in a new popup. */
export const PendingGaslessSwaps = ({
  activeRouteId,
}: {
  activeRouteId?: string
}) => {
  const [receipts, saveReceipts] = useReceipts()
  return (
    <>
      {receipts
        .filter(({ routeId }) => routeId !== activeRouteId)
        .map((receipt) => (
          <GaslessStatus
            key={`${receipt.routeId}:${receipt.txHash}`}
            receipt={receipt}
            onDismiss={() =>
              saveReceipts((items) =>
                items.filter(({ routeId }) => routeId !== receipt.routeId),
              )
            }
          />
        ))}
    </>
  )
}

interface Props {
  swap: GaslessSwap
  onSign: () => void
  onClose: () => void
  onSubmittingChange?: (submitting: boolean) => void
}

/** Shows what the user signs for a gasless swap and what becomes of it. */
export const GaslessSwapReview = ({
  swap,
  onSign,
  onClose,
  onSubmittingChange,
}: Props) => {
  const { fromToken, network, order, params, route, toToken } = swap

  // state
  const [receipts, saveReceipts] = useReceipts()
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [submitted, setSubmitted] = React.useState<GaslessReceipt>()
  const [hasExpired, setHasExpired] = React.useState(false)

  // queries
  const { account: recipient } = useAccountFromAddressQuery(order.recipient)
  const [submitGaslessSwap] = useSubmitGaslessSwapMutation()

  // Keep a local copy too if storage is unavailable.
  const saved = receipts.find(({ routeId }) => routeId === route.id)
  const receipt = saved ?? submitted
  const { isComplete, isTerminal, isUnavailable, status } = useGaslessStatus(
    isSubmitting ? undefined : receipt,
  )

  // computed
  const isFailed = (isTerminal && !isComplete) || isUnavailable
  const isInProgress =
    isSubmitting || (!!receipt && !isTerminal && !isUnavailable)
  const canSign = isSubmitting || (!receipt && !hasExpired)
  const recipientName = recipient?.name ?? order.recipient
  const soldAmount = formatAmount(order.sellAmount, fromToken)
  const validUntil = Number(order.deadline) * 1000

  // methods
  const onSignAndSwap = async () => {
    if (receipt || isSubmitting || Date.now() >= validUntil) {
      return
    }
    const pending = { routeId: route.id, txHash: '' }
    setIsSubmitting(true)
    onSubmittingChange?.(true)
    setSubmitted(pending)
    saveReceipts((items) => [...items, pending])
    onSign()
    try {
      // A lost reply can still mean acceptance. Keep checking by route ID.
      const result = await submitGaslessSwap({ params, route })
      if ('data' in result && result.data?.txHash) {
        const sent = { routeId: route.id, txHash: result.data.txHash }
        setSubmitted(sent)
        saveReceipts((items) =>
          items.map((item) => (item.routeId === route.id ? sent : item)),
        )
      }
    } finally {
      setIsSubmitting(false)
      onSubmittingChange?.(false)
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

  React.useEffect(() => {
    if (isTerminal && saved) {
      setSubmitted(saved)
      saveReceipts((items) =>
        items.filter(({ routeId }) => routeId !== route.id),
      )
    }
  }, [isTerminal, saved, route.id, saveReceipts])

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
          <Alert type={isUnavailable ? 'warning' : 'error'}>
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
        ) : receipt?.txHash || status !== undefined ? (
          <Alert type='info'>
            {formatLocale(S.BRAVE_WALLET_GASLESS_SWAP_PENDING, {
              $1: network.chainName,
            })}
          </Alert>
        ) : receipt && !isSubmitting ? (
          <Alert type='info'>{getLocale(S.BRAVE_WALLET_SWAP_PENDING)}</Alert>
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
