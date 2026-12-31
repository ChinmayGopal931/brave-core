// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Queries
import {
  useAddUserTokenMutation,
  useGetUserTokensRegistryQuery,
} from '$wallet/common/slices/api.slice'
import {
  selectAllUserAssetsFromQueryResult, //
} from '$wallet/common/slices/entities/blockchain-token.entity'

// Hooks
import { useEarnRate } from '$wallet/common/hooks/use_earn'
import {
  usePendingTransactions, //
} from '$wallet/common/hooks/use-pending-transaction'

// Options
import { makeNetworkAsset } from '$wallet/options/asset-options'

// Utils
import { formatLocale, getLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'
import { getAddressLabel } from '$wallet/utils/account-utils'
import {
  findTokenByChainAndContractAddress, //
} from '$wallet/utils/asset-utils'
import { getEarnAction } from '$wallet/utils/earn_transaction_utils'
import {
  formatExactCoins,
  formatRate,
  formatYearlyGain,
  getEarnPlaceName,
  isStaking,
} from '$wallet/utils/earn_utils'

// Components
import {
  ConfirmationInfoRow, //
} from '../confirmation_info_row/confirmation_info_row'
import { ConfirmationLayout } from '../confirmation_layout/confirmation_layout'
import { LoadingPanel } from '../loading_panel/loading_panel'

/** Confirms that coins start to earn, or come back. */
export const ConfirmEarnPanel = () => {
  // Hooks
  const {
    fromAccount,
    onConfirm,
    selectedPendingTransaction,
    transactionsNetwork,
  } = usePendingTransactions()
  const { userTokens } = useGetUserTokensRegistryQuery(undefined, {
    selectFromResult: (result) => ({
      userTokens: selectAllUserAssetsFromQueryResult(result),
    }),
  })
  const [addUserToken] = useAddUserTokenMutation()

  const action =
    selectedPendingTransaction && getEarnAction(selectedPendingTransaction)
  const { rate } = useEarnRate(action?.option)

  if (!fromAccount || !action) {
    return <LoadingPanel />
  }

  // Computed
  const { amount, option, type, validatorAddress } = action
  const { receipt, symbol } = option
  const place = getEarnPlaceName(option)
  const staking = rate?.staking
  const yearlyRate = validatorAddress
    ? staking?.validators.find(({ address }) => address === validatorAddress)
        ?.rate
    : rate?.perYear
  const coins = amount
    ? formatExactCoins(amount, option)
    : formatLocale(S.BRAVE_WALLET_EARN_ALL_COINS, { $1: symbol })
  const accountName = fromAccount.name
  const { description, heading, title } = {
    deposit: {
      title: getLocale(
        isStaking(option)
          ? S.BRAVE_WALLET_TRANSACTION_TYPE_NAME_STAKE
          : S.BRAVE_WALLET_ACCOUNTS_DEPOSIT,
      ),
      heading: coins,
      description: validatorAddress
        ? formatLocale(S.BRAVE_WALLET_EARN_CONFIRM_STAKE_DESCRIPTION, {
            $1: accountName,
          })
        : formatLocale(S.BRAVE_WALLET_EARN_CONFIRM_DEPOSIT_DESCRIPTION, {
            $1: accountName,
            $2: place,
          }),
    },
    stop: {
      title: formatLocale(S.BRAVE_WALLET_EARN_STOP_STAKING, { $1: symbol }),
      heading: getLocale(S.BRAVE_WALLET_EARN_CONFIRM_STOP_TITLE),
      description: getLocale(S.BRAVE_WALLET_EARN_CONFIRM_STOP_DESCRIPTION),
    },
    withdraw: {
      title: getLocale(S.BRAVE_WALLET_EARN_TAKE_OUT),
      heading: coins,
      description: formatLocale(
        S.BRAVE_WALLET_EARN_CONFIRM_WITHDRAWAL_DESCRIPTION,
        { $1: place, $2: accountName },
      ),
    },
  }[type]

  // Methods
  const onConfirmEarn = async () => {
    // Without it, the coins would seem to be gone.
    if (
      type === 'deposit'
      && receipt
      && transactionsNetwork
      && !findTokenByChainAndContractAddress(
        receipt.address,
        option.chainId,
        option.coin,
        userTokens,
      )
    ) {
      await addUserToken({
        ...makeNetworkAsset(transactionsNetwork),
        contractAddress: receipt.address,
        decimals: receipt.decimals,
        isErc20: true,
        logo: receipt.logo,
        name: receipt.name,
        symbol: receipt.symbol,
      })
    }
    await onConfirm()
  }

  return (
    <ConfirmationLayout
      title={title}
      heading={heading}
      description={description}
      spending={
        type === 'deposit' && option.assetAddress && amount
          ? { tokenAddress: option.assetAddress, amount }
          : undefined
      }
      onConfirm={onConfirmEarn}
    >
      {type === 'deposit' && (
        <>
          {yearlyRate !== undefined && amount && (
            <>
              <ConfirmationInfoRow
                label={getLocale(S.BRAVE_WALLET_EARN_RATE_TODAY)}
              >
                {formatLocale(S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR, {
                  $1: formatRate(yearlyRate),
                })}
              </ConfirmationInfoRow>
              <ConfirmationInfoRow
                label={getLocale(S.BRAVE_WALLET_EARN_YOU_EARN)}
              >
                {formatYearlyGain(
                  new Amount(amount)
                    .minus(staking?.accountDeposit ?? '')
                    .format(),
                  option,
                  yearlyRate,
                )}
              </ConfirmationInfoRow>
            </>
          )}
          {receipt && (
            <ConfirmationInfoRow label={getLocale(S.BRAVE_WALLET_EARN_YOU_GET)}>
              {receipt.symbol}
            </ConfirmationInfoRow>
          )}
          {validatorAddress && (
            <ConfirmationInfoRow
              label={getLocale(S.BRAVE_WALLET_EARN_VALIDATOR)}
            >
              {getAddressLabel(validatorAddress)}
            </ConfirmationInfoRow>
          )}
          {validatorAddress && staking && (
            <ConfirmationInfoRow
              label={getLocale(
                S.BRAVE_WALLET_EARN_STAKE_ACCOUNT_DEPOSIT_INCLUDED,
              )}
            >
              {formatExactCoins(staking.accountDeposit, option)}
            </ConfirmationInfoRow>
          )}
        </>
      )}
    </ConfirmationLayout>
  )
}
