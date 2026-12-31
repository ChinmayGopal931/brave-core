// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'
import ProgressRing from '@brave/nala/react/progressRing'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'
import type { EarnRate } from '$wallet/utils/earn_rate_utils'

// queries
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'

// hooks
import { useEarnTokens } from '$wallet/common/hooks/use_earn'
import { useAddEarnTransactions } from '../../hooks/use_add_earn_transactions'
import { useSelectedBalance } from '../../hooks/use_selected_balance'
import type { useValidatorChoice } from '../../hooks/use_validator_choice'

// options
import { EARN_PLACES, EarnOption } from '$wallet/options/earn_options'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'
import { findAccountByUniqueKey } from '$wallet/utils/account-utils'
import { parseTokenBalance } from '$wallet/utils/balance-utils'
import { EarnBalance, getDepositLimits } from '$wallet/utils/earn_balance_utils'
import {
  formatCoins,
  formatExactCoins,
  formatYearlyGain,
  isStaking,
} from '$wallet/utils/earn_utils'

// components
import { SummaryRow } from '$wallet/components/shared/summary_row/summary_row'
import {
  CreateAccountTab, //
} from '$wallet/page/screens/composer_ui/create_account/create_account'
import {
  AmountInput, //
} from '$wallet/page/screens/shared-screen-components/form/amount_input'
import {
  NoEtherHint, //
} from '$wallet/page/screens/shared-screen-components/form/no_ether_hint'
import { AccountDropdown } from '../account_dropdown/account_dropdown'
import { ValidatorDropdown } from '../validator_dropdown/validator_dropdown'

// styles
import {
  Form,
  Summary,
} from '$wallet/page/screens/shared-screen-components/form/form.style'

interface Props {
  option: EarnOption
  rate?: EarnRate
  validatorChoice: ReturnType<typeof useValidatorChoice>
  balances: EarnBalance[]
  /** Of all coins, to see which accounts can pay the network. */
  allBalances: EarnBalance[]
  isLoading: boolean
  pendingAccounts: ReadonlySet<string>
}

/** Puts coins into a place. */
export const DepositForm = (props: Props) => {
  const {
    allBalances,
    balances,
    isLoading,
    pendingAccounts,
    option,
    rate,
    validatorChoice,
  } = props

  // routing
  const history = useHistory()

  // state
  const [amountText, setAmountText] = React.useState('')

  // hooks
  const [selected, setAccountKey] = useSelectedBalance(balances)
  const token = useEarnTokens()[option.id]
  const { accounts } = useAccountsQuery()
  const {
    add,
    isError,
    isLoading: isAdding,
    approvalCleanupFailed,
  } = useAddEarnTransactions()

  // computed
  const staking = rate?.staking
  const validator = validatorChoice.selected
  const place = EARN_PLACES[option.placeId].name
  const isOpen =
    rate?.isOpen && (!staking || validatorChoice.choices.length > 0)
  const { isNearlyFull, max, min } = getDepositLimits(
    option,
    rate,
    selected?.available,
  )
  const amount = parseTokenBalance(amountText, option.decimals)
  const isTooMuch = !!amount && !!selected && BigInt(amount) > max
  const isTooLittle = !!amount && BigInt(amount) < min
  const account = findAccountByUniqueKey(
    accounts,
    selected?.accountId.uniqueKey,
  )
  const needsEther =
    option.coin === BraveWallet.CoinType.ETH
    && allBalances.some(
      (balance) =>
        balance.optionId === 'eth'
        && balance.available === '0'
        && balance.accountId.uniqueKey === selected?.accountId.uniqueKey,
    )
  const yearlyRate = staking ? validator?.rate : rate?.perYear

  // methods
  const getAmountError = () => {
    if (isTooMuch) {
      const largestAmount = formatExactCoins(max.toString(), option)
      return isNearlyFull
        ? formatLocale(S.BRAVE_WALLET_EARN_PLACE_LIMIT, {
            $1: place,
            $2: largestAmount,
          })
        : formatLocale(S.BRAVE_WALLET_EARN_LARGEST_AMOUNT, {
            $1: largestAmount,
          })
    }
    return isTooLittle
      ? formatLocale(S.BRAVE_WALLET_EARN_SMALLEST_AMOUNT, {
          $1: formatExactCoins(min.toString(), option),
        })
      : undefined
  }

  const onDeposit = async () => {
    if (!amount || !selected) {
      return
    }
    const isAdded = await add({
      type: 'deposit',
      optionId: option.id,
      accountId: selected.accountId,
      amount: new Amount(amount).plus(staking?.accountDeposit ?? '').format(),
      validatorAddress: validator?.address,
    })
    if (isAdded) {
      setAmountText('')
    }
  }

  // render
  if (isLoading) {
    return (
      <Form>
        <ProgressRing />
      </Form>
    )
  }

  if (!accounts.some(({ accountId }) => accountId.coin === option.coin)) {
    return (
      <CreateAccountTab
        network={option}
        onCancel={() => history.push(WalletRoutes.Earn)}
      />
    )
  }

  if (!isOpen) {
    return (
      <Form>
        <Alert type='warning'>
          {isOpen === undefined
            ? formatLocale(S.BRAVE_WALLET_EARN_PLACE_UNREACHABLE, { $1: place })
            : staking
              ? getLocale(S.BRAVE_WALLET_EARN_STAKING_UNAVAILABLE)
              : formatLocale(S.BRAVE_WALLET_EARN_PLACE_CLOSED, { $1: place })}
        </Alert>
      </Form>
    )
  }

  return (
    <Form>
      <AccountDropdown
        label={getLocale(S.BRAVE_WALLET_FROM)}
        balances={balances}
        selected={selected}
        getText={(balance) => formatCoins(balance.available, option)}
        onChange={setAccountKey}
      />
      <AmountInput
        symbol={option.symbol}
        value={amountText}
        onChange={setAmountText}
        error={getAmountError()}
        max={{
          label: getLocale(S.BRAVE_SWAP_MAX),
          isDisabled: max === BigInt(0),
          onClick: () =>
            setAmountText(
              new Amount(max.toString())
                .divideByDecimals(option.decimals)
                .format(),
            ),
        }}
      />
      {staking && (
        <ValidatorDropdown
          validators={validatorChoice.choices}
          selected={validator}
          count={staking.validators.length}
          onChange={validatorChoice.select}
        />
      )}
      {amount && (
        <Summary>
          {yearlyRate !== undefined && (
            <SummaryRow
              label={getLocale(S.BRAVE_WALLET_EARN_YOU_EARN)}
              value={formatYearlyGain(amount, option, yearlyRate)}
            />
          )}
          {option.receipt && (
            <SummaryRow
              label={getLocale(S.BRAVE_WALLET_EARN_YOU_GET)}
              value={option.receipt.symbol}
            />
          )}
          {staking && (
            <SummaryRow
              label={getLocale(S.BRAVE_WALLET_EARN_STAKE_ACCOUNT_DEPOSIT)}
              value={formatCoins(staking.accountDeposit, option)}
            />
          )}
        </Summary>
      )}
      {needsEther && (
        <NoEtherHint
          account={account}
          usdc={option.id === 'usdc' ? token : undefined}
        />
      )}
      {isError && (
        <Alert type='error'>
          {getLocale(
            approvalCleanupFailed
              ? S.BRAVE_WALLET_DEPOSIT_APPROVAL_CLEANUP_ERROR
              : S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR,
          )}
        </Alert>
      )}
      <Button
        isLoading={isAdding}
        isDisabled={
          !amount
          || !selected
          || pendingAccounts.has(selected.accountId.uniqueKey)
          || isTooMuch
          || isTooLittle
          || needsEther
          || (!!staking && !validator)
        }
        onClick={onDeposit}
      >
        {formatLocale(
          isStaking(option)
            ? S.BRAVE_WALLET_EARN_STAKE_AMOUNT
            : S.BRAVE_WALLET_DEPOSIT_X,
          { $1: amount ? formatCoins(amount, option) : option.symbol },
        )}
      </Button>
    </Form>
  )
}
