// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'

// types
import type { EarnOption } from '$wallet/options/earn_options'
import type { EarnBalance } from '$wallet/utils/earn_balance_utils'
import type { EarnRate } from '$wallet/utils/earn_rate_utils'

// hooks
import { useAddEarnTransactions } from '../../hooks/use_add_earn_transactions'
import { useSelectedBalance } from '../../hooks/use_selected_balance'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'
import { parseTokenBalance } from '$wallet/utils/balance-utils'
import { formatCoins, formatExactCoins } from '$wallet/utils/earn_utils'

// components
import {
  AmountInput, //
} from '$wallet/page/screens/shared-screen-components/form/amount_input'
import { AccountDropdown } from '../account_dropdown/account_dropdown'

// styles
import { Form } from '$wallet/page/screens/shared-screen-components/form/form.style'

interface Props {
  option: EarnOption
  rate?: EarnRate
  balances: EarnBalance[]
  pendingAccounts: ReadonlySet<string>
}

/** Takes coins out of places that pay back at once. */
export const WithdrawForm = (props: Props) => {
  const { balances, pendingAccounts, option, rate } = props

  // state
  const [amountText, setAmountText] = React.useState('')
  const [isEverything, setIsEverything] = React.useState(false)

  // hooks
  const [selected, setAccountKey] = useSelectedBalance(balances)
  const { add, isError, isLoading } = useAddEarnTransactions()

  // computed
  const cash = rate?.cash
  const deposited = selected?.deposited ?? '0'
  // The deposit still grows, and the user can change the account.
  const text = isEverything
    ? new Amount(deposited).divideByDecimals(option.decimals).format()
    : amountText
  const amount = parseTokenBalance(text, option.decimals)
  const isTooMuch = !!amount && !!selected && BigInt(amount) > BigInt(deposited)
  const hasNoCash = !!amount && !!cash && BigInt(amount) > BigInt(cash)
  const amountError = isTooMuch
    ? formatLocale(S.BRAVE_WALLET_EARN_DEPOSITED_AMOUNT, {
        $1: formatExactCoins(deposited, option),
      })
    : hasNoCash
      ? formatLocale(S.BRAVE_WALLET_EARN_CASH_LIMIT, {
          $1: formatExactCoins(cash, option),
        })
      : undefined

  // methods
  const onWithdraw = async () => {
    if (!amount || !selected) {
      return
    }
    const isAdded = await add({
      type: 'withdraw',
      optionId: option.id,
      accountId: selected.accountId,
      // A number would leave behind what the deposit earns until then.
      amount: isEverything ? undefined : amount,
    })
    if (isAdded) {
      setAmountText('')
      setIsEverything(false)
    }
  }

  // render
  return (
    <Form>
      <AccountDropdown
        label={getLocale(S.BRAVE_WALLET_EARN_BACK_TO)}
        balances={balances}
        selected={selected}
        getText={(balance) => formatCoins(balance.deposited, option)}
        onChange={setAccountKey}
      />
      <AmountInput
        symbol={option.symbol}
        value={text}
        onChange={(value) => {
          setAmountText(value)
          setIsEverything(false)
        }}
        error={amountError}
        max={{
          label: getLocale(S.BRAVE_WALLET_EARN_EVERYTHING),
          isDisabled: !selected,
          onClick: () => setIsEverything(true),
        }}
      />
      {isError && (
        <Alert type='error'>
          {getLocale(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR)}
        </Alert>
      )}
      <Button
        isLoading={isLoading}
        isDisabled={
          !amount
          || !selected
          || pendingAccounts.has(selected.accountId.uniqueKey)
          || isTooMuch
          || hasNoCash
        }
        onClick={onWithdraw}
      >
        {formatLocale(S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT, {
          $1: amount ? formatCoins(amount, option) : option.symbol,
        })}
      </Button>
    </Form>
  )
}
