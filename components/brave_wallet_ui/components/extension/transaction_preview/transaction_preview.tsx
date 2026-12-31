// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'

// types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'

// queries
import {
  useGetEvmSimulationQuery,
  useGetNetworkQuery,
} from '$wallet/common/slices/api.slice'
import {
  useGetCombinedTokensListQuery, //
} from '$wallet/common/slices/api.slice.extra'

// hooks
import useGetTokenInfo from '$wallet/common/hooks/use-get-token-info'
import { useTokenPrices } from '$wallet/common/hooks/use_token_prices'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { getAddressLabel } from '$wallet/utils/account-utils'
import Amount from '$wallet/utils/amount'
import { isUnlimitedAllowance } from '$wallet/utils/approval_utils'
import { isTransactionPreviewEnabled } from '$wallet/utils/feature_utils'
import {
  computeFiatAmount,
  getTokenPriceFromRegistry,
} from '$wallet/utils/pricing-utils'

import {
  findKnownToken,
  getTokensWithValue,
  getValueChange,
} from '$wallet/utils/simulation_utils'

// components
import {
  LoadingSkeleton, //
} from '$wallet/components/shared/loading-skeleton/index'
import { TokenIcon } from '$wallet/components/shared/token_icon/token_icon'

// styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import { InfoBox } from '../allow_spend_panel/allow_spend_panel.style'
import { ConfirmationInfoRow } from '../confirmation_info_row/confirmation_info_row'

// The chain moves on while the user reads.
const REFRESH_INTERVAL_MS = 15_000
// A contract can answer with any text.
const MAX_REASON_LENGTH = 120
// The limits of Rabby Wallet for a trade.
const WARNING_LOSS_PERCENTAGE = 10
const DANGER_LOSS_PERCENTAGE = 20

const { EvmSimulationAssetKind, EvmSimulationApprovalKind } = BraveWallet

interface AssetArg {
  network: BraveWallet.NetworkInfo
  contractAddress: string
  tokenId?: string
}

/** Finds a token, and tells if it's one that Brave Wallet knows. */
const useAsset = ({ network, contractAddress, tokenId }: AssetArg) => {
  const { data: knownTokens } = useGetCombinedTokensListQuery()
  const knownToken = React.useMemo(
    () => findKnownToken(contractAddress, network, knownTokens),
    [contractAddress, network, knownTokens],
  )
  const { tokenInfo, isLoading } = useGetTokenInfo(
    knownToken && !tokenId ? skipToken : { contractAddress, network, tokenId },
  )
  return {
    token: tokenId ? tokenInfo : (knownToken ?? tokenInfo),
    isLoading: (!knownToken || !!tokenId) && !tokenInfo && isLoading,
    isKnown: !!knownToken,
  }
}

const BalanceChange = ({
  change,
  network,
}: {
  change: BraveWallet.EvmSimulationBalanceChange
  network: BraveWallet.NetworkInfo
}) => {
  const { kind, contractAddress, tokenId, amount, isIncoming } = change
  const isNft =
    kind === EvmSimulationAssetKind.kErc721
    || kind === EvmSimulationAssetKind.kErc1155

  // hooks
  const { token, isKnown, isLoading } = useAsset({
    network,
    contractAddress,
    tokenId: isNft ? tokenId : undefined,
  })
  const tokens = React.useMemo(() => [token], [token])
  const { fiatCurrency, spotPrices } = useTokenPrices(tokens)

  if (isLoading) {
    return (
      <LoadingSkeleton
        width='100%'
        height={32}
      />
    )
  }

  // computed
  const name = token?.symbol || getAddressLabel(contractAddress)
  const text = isNft
    ? `${new Amount(amount).format()} ${name} #${new Amount(tokenId).format()}`
    : token
      ? new Amount(amount)
          .divideByDecimals(token.decimals)
          .formatAsAsset(6, name)
      : name
  const hasPrice =
    !isNft && token && !!getTokenPriceFromRegistry(spotPrices, token)

  return (
    <Row
      gap='12px'
      justifyContent='space-between'
    >
      <Row
        width='unset'
        gap='8px'
        justifyContent='flex-start'
      >
        <TokenIcon token={token} />
        <Column alignItems='flex-start'>
          <Text
            variant='small.semibold'
            textColor={isIncoming ? 'success' : 'error'}
            textAlign='left'
          >
            {isIncoming ? '+' : '\u2212'}
            {text}
          </Text>
          {!isKnown && (
            <Text
              variant='xSmall.regular'
              textColor='warning'
              textAlign='left'
            >
              {getLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_UNKNOWN_TOKEN)}
            </Text>
          )}
        </Column>
      </Row>
      {hasPrice && (
        <Text
          variant='small.regular'
          textColor='secondary'
          textAlign='right'
        >
          {computeFiatAmount({ spotPrices, value: amount, token }).formatAsFiat(
            fiatCurrency,
            2,
          )}
        </Text>
      )}
    </Row>
  )
}

const Total = ({
  changes,
  network,
}: {
  changes: BraveWallet.EvmSimulationBalanceChange[]
  network: BraveWallet.NetworkInfo
}) => {
  // hooks
  const { data: knownTokens } = useGetCombinedTokensListQuery()
  const tokens = React.useMemo(
    () => getTokensWithValue(changes, network, knownTokens),
    [changes, network, knownTokens],
  )
  const { fiatCurrency, spotPrices } = useTokenPrices(tokens)

  // computed
  const value = getValueChange(changes, tokens, spotPrices)
  if (!value) {
    return null
  }
  const { total, lossPercentage } = value
  const isGain = total.gte(0)

  return (
    <>
      <Row justifyContent='space-between'>
        <Text
          variant='small.regular'
          textColor='secondary'
        >
          {getLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_TOTAL)}
        </Text>
        <Text
          variant='small.semibold'
          textColor={isGain ? 'success' : 'error'}
        >
          {isGain ? '+' : '\u2212'}
          {total.times(isGain ? 1 : -1).formatAsFiat(fiatCurrency, 2)}
        </Text>
      </Row>
      {lossPercentage >= WARNING_LOSS_PERCENTAGE && (
        <Text
          variant='small.semibold'
          textColor={
            lossPercentage > DANGER_LOSS_PERCENTAGE ? 'error' : 'warning'
          }
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_VALUE_LOSS).replace(
            '$1',
            `${Math.floor(lossPercentage)}%`,
          )}
        </Text>
      )}
    </>
  )
}

const Approval = ({
  approval,
  network,
}: {
  approval: BraveWallet.EvmSimulationApproval
  network: BraveWallet.NetworkInfo
}) => {
  const { kind, contractAddress, spender, tokenId, amount } = approval
  const { token } = useAsset({ network, contractAddress })

  // computed
  const name = token?.symbol || getAddressLabel(contractAddress)
  const isErc20 = kind === EvmSimulationApprovalKind.kErc20
  const isForAll = kind === EvmSimulationApprovalKind.kApprovalForAll
  const isRevoke = isErc20
    ? new Amount(amount).isZero()
    : isForAll && !approval.approved
  const isUnlimited = isErc20 && isUnlimitedAllowance({ allowance: amount })

  const getValue = () => {
    if (isRevoke) {
      return name
    }
    if (isForAll || isUnlimited) {
      return formatLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_ALL_OF_TOKEN, {
        $1: name,
      })
    }
    if (!isErc20) {
      return `${name} #${new Amount(tokenId).format()}`
    }
    return token
      ? new Amount(amount)
          .divideByDecimals(token.decimals)
          .formatAsAsset(6, name)
      : name
  }

  return (
    <ConfirmationInfoRow
      label={getLocale(
        isRevoke
          ? S.BRAVE_WALLET_TRANSACTION_PREVIEW_NO_LONGER_SPENDS
          : S.BRAVE_WALLET_TRANSACTION_PREVIEW_CAN_SPEND,
      ).replace('$1', getAddressLabel(spender))}
      valueColor={
        isRevoke || !(isForAll || isUnlimited) ? 'primary' : 'warning'
      }
    >
      {getValue()}
    </ConfirmationInfoRow>
  )
}

const Result = ({
  simulation: { success, revertReason, balanceChanges, approvals },
  network,
}: {
  simulation: BraveWallet.EvmSimulationResult
  network: BraveWallet.NetworkInfo
}) => {
  if (!success) {
    return (
      <>
        <Text
          variant='small.semibold'
          textColor='error'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_FAILS)}
        </Text>
        {revertReason && (
          <Text
            variant='small.regular'
            textColor='secondary'
            textAlign='left'
          >
            {getLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_REASON).replace(
              '$1',
              () => revertReason.slice(0, MAX_REASON_LENGTH),
            )}
          </Text>
        )}
      </>
    )
  }

  // What the user loses comes first.
  const changes = [
    ...balanceChanges.filter(({ isIncoming }) => !isIncoming),
    ...balanceChanges.filter(({ isIncoming }) => isIncoming),
  ]
  return (
    <>
      {changes.map((change) => (
        <BalanceChange
          key={`${change.contractAddress}-${change.tokenId}`}
          change={change}
          network={network}
        />
      ))}
      {changes.length > 1 && (
        <Total
          changes={balanceChanges}
          network={network}
        />
      )}
      {approvals.map((approval) => (
        <Approval
          key={[
            approval.contractAddress,
            approval.spender,
            approval.kind,
            approval.tokenId,
          ].join('-')}
          approval={approval}
          network={network}
        />
      ))}
      {!changes.length && !approvals.length && (
        <Text
          variant='small.regular'
          textColor='primary'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_NO_CHANGES)}
        </Text>
      )}
      <Text
        variant='xSmall.regular'
        textColor='tertiary'
        textAlign='left'
      >
        {getLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_ESTIMATE)}
      </Text>
    </>
  )
}

/** Tells what a transaction takes from the wallet and what it brings. */
export const TransactionPreview = ({
  transaction,
}: {
  transaction: Pick<
    SerializableTransactionInfo,
    'id' | 'chainId' | 'fromAccountId'
  >
}) => {
  const { id, chainId, fromAccountId } = transaction
  const isSupported =
    fromAccountId.coin === BraveWallet.CoinType.ETH
    && isTransactionPreviewEnabled()

  // queries
  const { data: network } = useGetNetworkQuery(
    isSupported ? { chainId, coin: fromAccountId.coin } : skipToken,
  )
  // `currentData` never belongs to the transaction that was shown before.
  const { currentData: simulation, isError } = useGetEvmSimulationQuery(
    isSupported ? id : skipToken,
    {
      pollingInterval: REFRESH_INTERVAL_MS,
      refetchOnMountOrArgChange: true,
    },
  )

  if (!isSupported) {
    return null
  }

  const renderContent = () => {
    if (simulation === null || isError) {
      return (
        <Text
          variant='small.regular'
          textColor='secondary'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_UNAVAILABLE)}
        </Text>
      )
    }
    return simulation && network ? (
      <Result
        simulation={simulation}
        network={network}
      />
    ) : (
      <LoadingSkeleton
        width='100%'
        height={32}
      />
    )
  }

  return (
    <InfoBox width='100%'>
      <Column
        padding='16px'
        gap='12px'
        width='100%'
        alignItems='stretch'
      >
        <Text
          variant='small.semibold'
          textColor='secondary'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_TRANSACTION_PREVIEW_TITLE)}
        </Text>
        {renderContent()}
      </Column>
    </InfoBox>
  )
}
