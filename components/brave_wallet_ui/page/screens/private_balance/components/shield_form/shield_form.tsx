// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import {
  APPROVAL_CLEANUP_ERROR, //
} from '$wallet/common/slices/endpoints/add_evm_transactions'

// queries
import {
  useAccountsQuery,
  useGetCombinedTokensListQuery,
} from '$wallet/common/slices/api.slice.extra'
import {
  useAddEvmTransactionsMutation,
  useGetAccountTokenCurrentBalanceQuery,
  useGetNetworkQuery,
} from '$wallet/common/slices/api.slice'

// hooks
import {
  getWalletShieldHandler, //
} from '$wallet/common/hooks/use_shielded_balance'

// options
import { makeNetworkAsset } from '$wallet/options/asset-options'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'
import { getAddressLabel } from '$wallet/utils/account-utils'
import {
  findTokenByChainAndContractAddress, //
} from '$wallet/utils/asset-utils'
import {
  formatUsdc,
  parseShieldDeposit,
  parseUsdc,
  PRIVACY_POOLS,
  splitShieldAmount,
  USDC_DECIMALS,
} from '$wallet/utils/shield_utils'

// components
import { SummaryRow } from '$wallet/components/shared/summary_row/summary_row'
import {
  AmountInput, //
} from '$wallet/page/screens/shared-screen-components/form/amount_input'
import {
  FieldLabel, //
} from '$wallet/page/screens/shared-screen-components/form/field_label'
import {
  NoEtherHint, //
} from '$wallet/page/screens/shared-screen-components/form/no_ether_hint'
import { VisibilityInfo } from '../visibility_info/visibility_info'

// styles
import { Text } from '$wallet/components/shared/style'
import {
  Dropdown,
  Form,
  Summary,
} from '$wallet/page/screens/shared-screen-components/form/form.style'
import { Amounts } from '../../private_balance.style'

const COMMON_AMOUNTS = [25, 100, 500, 1000]
// The network can't estimate a deposit before it has the approval.
const DEPOSIT_GAS_LIMIT = '0xaae60'

interface Props {
  balance: BraveWallet.ShieldedBalance
  isShielding: boolean
}

/** Moves USDC from a public account into the private balance. */
export const ShieldForm = ({ balance, isShielding }: Props) => {
  // state
  const [accountKey, setAccountKey] = React.useState<string>()
  const [amountText, setAmountText] = React.useState('')
  const [isCreating, setIsCreating] = React.useState(false)
  const [error, setError] = React.useState<string>()

  // queries
  const { accounts } = useAccountsQuery()
  const { data: tokens } = useGetCombinedTokensListQuery()
  const { data: network } = useGetNetworkQuery({
    chainId: balance.chainId,
    coin: BraveWallet.CoinType.ETH,
  })
  const [addEvmTransactions] = useAddEvmTransactionsMutation()

  // computed
  const pools = PRIVACY_POOLS[balance.chainId]
  const ethereumAccounts = accounts.filter(
    ({ accountId }) => accountId.coin === BraveWallet.CoinType.ETH,
  )
  const account =
    ethereumAccounts.find(({ accountId }) => accountId.uniqueKey === accountKey)
    ?? ethereumAccounts[0]
  const usdc = React.useMemo(
    () =>
      findTokenByChainAndContractAddress(
        pools?.usdc ?? '',
        balance.chainId,
        BraveWallet.CoinType.ETH,
        tokens,
      ),
    [balance.chainId, pools, tokens],
  )
  const { currentData: usdcBalance } = useGetAccountTokenCurrentBalanceQuery(
    account && usdc ? { accountId: account.accountId, token: usdc } : skipToken,
  )
  const { currentData: ethBalance } = useGetAccountTokenCurrentBalanceQuery(
    account && network
      ? { accountId: account.accountId, token: makeNetworkAsset(network) }
      : skipToken,
  )
  const amount = parseUsdc(amountText)
  const isTooSmall = !!amount && new Amount(amount).lt(balance.minimumDeposit)
  const isTooMuch =
    !!amount && !!usdcBalance && new Amount(amount).gt(usdcBalance)
  const amountError = isTooMuch
    ? getLocale(S.BRAVE_WALLET_SWAP_INSUFFICIENT_BALANCE)
    : isTooSmall
      ? formatLocale(S.BRAVE_WALLET_MINIMUM_AMOUNT, {
          $1: formatUsdc(balance.minimumDeposit),
        })
      : undefined
  const needsEther = !!ethBalance && new Amount(ethBalance).isZero()
  const { fee, rest } = splitShieldAmount(amount ?? '0', balance.depositFeeBps)

  // methods
  const onShield = async () => {
    if (!account || !amount || !network || !pools) {
      return
    }
    setIsCreating(true)
    setError(undefined)
    try {
      const { transactions } =
        await getWalletShieldHandler().createDeposit(amount)
      if (!transactions.length) {
        setError(S.BRAVE_WALLET_PRIVATE_BALANCE_DEPOSIT_ERROR)
        return
      }
      await addEvmTransactions(
        transactions.map(({ to, data }) => ({
          chainId: network.chainId,
          from: account.accountId,
          to,
          value: '0x0',
          data,
          gasLimit: parseShieldDeposit(network.chainId, { to, data })
            ? DEPOSIT_GAS_LIMIT
            : '',
          swapInfo: undefined,
        })),
      ).unwrap()
      setAmountText('')
    } catch (reason) {
      setError(
        reason === APPROVAL_CLEANUP_ERROR
          ? S.BRAVE_WALLET_DEPOSIT_APPROVAL_CLEANUP_ERROR
          : S.BRAVE_WALLET_PRIVATE_BALANCE_DEPOSIT_ERROR,
      )
    } finally {
      setIsCreating(false)
    }
  }

  // render
  return (
    <Form>
      <Dropdown
        value={account?.accountId.uniqueKey}
        onChange={({ value }) => setAccountKey(value)}
      >
        <div slot='label'>
          <FieldLabel>{getLocale(S.BRAVE_WALLET_FROM)}</FieldLabel>
        </div>
        <div slot='value'>
          {[account?.name, usdcBalance && formatUsdc(usdcBalance)]
            .filter(Boolean)
            .join(' \u00b7 ')}
        </div>
        {ethereumAccounts.map(({ accountId, address, name }) => (
          <leo-option
            key={accountId.uniqueKey}
            value={accountId.uniqueKey}
          >
            {name} ({getAddressLabel(address)})
          </leo-option>
        ))}
      </Dropdown>
      <AmountInput
        symbol='USDC'
        value={amountText}
        onChange={setAmountText}
        error={amountError}
      />
      <Amounts>
        {COMMON_AMOUNTS.map((value) => (
          <Button
            key={value}
            kind='outline'
            size='tiny'
            isDisabled={
              !usdcBalance
              || new Amount(value)
                .multiplyByDecimals(USDC_DECIMALS)
                .gt(usdcBalance)
            }
            onClick={() => setAmountText(`${value}`)}
          >
            {value.toLocaleString()}
          </Button>
        ))}
        <Text
          variant='small.regular'
          textColor='tertiary'
        >
          {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_ROUND_AMOUNTS_HINT)}
        </Text>
      </Amounts>
      {amount && (
        <Summary>
          <SummaryRow
            label={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_ADDED_AMOUNT)}
            value={formatUsdc(rest)}
          />
          <SummaryRow
            label={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_POOL_FEE)}
            value={`${formatUsdc(fee)} (${balance.depositFeeBps / 100}%)`}
          />
        </Summary>
      )}
      {needsEther && (
        <NoEtherHint
          account={account}
          usdc={usdc}
        />
      )}
      {error && <Alert type='error'>{getLocale(error)}</Alert>}
      <Button
        isLoading={isCreating || isShielding}
        isDisabled={!amount || !!amountError || needsEther || isShielding}
        onClick={onShield}
      >
        {formatLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_SHIELD_AMOUNT, {
          $1: amount ? formatUsdc(amount) : 'USDC',
        })}
      </Button>
      <VisibilityInfo />
    </Form>
  )
}
