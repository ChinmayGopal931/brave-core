// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// options
import {
  EARN_OPTIONS,
  EARN_PLACES,
  EarnOption,
  getEarnOption,
} from '../options/earn_options'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import Amount from './amount'
import { formatTokenBalanceWithSymbol } from './balance-utils'
import type { EarnAction } from './earn_transaction_utils'
import { isEarnEnabled } from './feature_utils'

export const formatCoins = (
  amount: string,
  { decimals, symbol }: Pick<EarnOption, 'decimals' | 'symbol'>,
) => formatTokenBalanceWithSymbol(amount, decimals, symbol)

/** Doesn't round, for limits and for what a transaction moves. */
export const formatExactCoins = (
  amount: string,
  { decimals, symbol }: EarnOption,
) =>
  new Amount(amount).divideByDecimals(decimals).formatAsAsset(undefined, symbol)

/** Finds what a token can earn with, or what it already earns with. */
export const findEarnOption = ({
  chainId,
  coin,
  contractAddress,
}: Pick<BraveWallet.BlockchainToken, 'chainId' | 'coin' | 'contractAddress'>):
  | EarnOption
  | undefined =>
  isEarnEnabled()
    ? EARN_OPTIONS.find(
        (option) =>
          option.coin === coin
          && option.chainId === chainId
          && [option.assetAddress, option.receipt?.address].some(
            (address) =>
              address?.toLowerCase() === contractAddress.toLowerCase(),
          ),
      )
    : undefined

export const formatRate = (rate: number) => `${(rate * 100).toFixed(2)}%`

/** Tells what a deposit earns in a year, in the coin that comes back. */
export const formatYearlyGain = (
  amount: string,
  { id, paysBackAs = id }: EarnOption,
  ratePerYear: number,
) =>
  formatLocale(S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR, {
    $1: formatCoins(
      new Amount(amount).times(ratePerYear).format(),
      getEarnOption(paysBackAs),
    ),
  })

export const isStaking = ({ placeId }: EarnOption) =>
  placeId === 'lido' || placeId === 'solana'

/** Names the place of a deposit, and who passes the deposit on to it. */
export const getEarnPlaceName = ({ intermediary, placeId }: EarnOption) => {
  const { name } = EARN_PLACES[placeId]
  if (placeId === 'solana') {
    return getLocale(S.BRAVE_WALLET_EARN_SOLANA_STAKING)
  }
  return intermediary
    ? formatLocale(S.BRAVE_WALLET_EARN_PLACE_THROUGH, {
        $1: name,
        $2: intermediary,
      })
    : name
}

/** Describes an action like "Put 5 USDC into Aave". */
export const describeEarnAction = ({ amount, option, type }: EarnAction) => {
  const { placeId, symbol } = option
  const place = getEarnPlaceName(option)
  const coins = formatCoins(amount ?? '', option)
  switch (type) {
    case 'deposit':
      if (placeId === 'solana') {
        return formatLocale(S.BRAVE_WALLET_EARN_STAKE_AMOUNT, { $1: coins })
      }
      return formatLocale(
        placeId === 'lido'
          ? S.BRAVE_WALLET_EARN_STAKE_AMOUNT_WITH
          : S.BRAVE_WALLET_EARN_PUT_AMOUNT_INTO,
        { $1: coins, $2: place },
      )
    case 'stop':
      return formatLocale(S.BRAVE_WALLET_EARN_STOP_STAKING, { $1: symbol })
    case 'withdraw':
      return amount
        ? formatLocale(S.BRAVE_WALLET_EARN_TAKE_AMOUNT_OUT_OF, {
            $1: coins,
            $2: place,
          })
        : formatLocale(S.BRAVE_WALLET_EARN_TAKE_ALL_OUT_OF, {
            $1: symbol,
            $2: place,
          })
  }
}
