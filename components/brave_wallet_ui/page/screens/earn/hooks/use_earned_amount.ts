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
import type { EarnOption } from '$wallet/options/earn_options'

// queries
import {
  useGetEarnMovesQuery,
  useGetTransactionsQuery,
} from '$wallet/common/slices/api.slice'

// utils
import {
  areSharesExplained,
  EarnBalance,
} from '$wallet/utils/earn_balance_utils'
import { getEarnAction } from '$wallet/utils/earn_transaction_utils'

const MAX_TRANSACTIONS = 50

const isAboutReceipt = (tx: SerializableTransactionInfo, address: string) => {
  const { ethTxData, ethTxData1559 } = tx.txDataUnion
  return [
    getEarnAction(tx)?.option.receipt?.address,
    (ethTxData1559?.baseData ?? ethTxData)?.to,
    tx.swapInfo?.sourceTokenAddress,
    tx.swapInfo?.destinationTokenAddress,
  ].some((other) => other?.toLowerCase() === address.toLowerCase())
}

const getPositive = (amount: bigint) =>
  amount > BigInt(0) ? amount.toString() : undefined

/**
 * Returns what a deposit earned so far. Undefined if that's nothing, or if the
 * wallet doesn't know all deposits and withdrawals.
 */
export const useEarnedAmount = (
  option: EarnOption,
  { accountId, deposited, shares, stakes }: EarnBalance,
): string | undefined => {
  const receiptAddress = option.receipt?.address

  // queries
  const { data: transactions } = useGetTransactionsQuery(
    deposited === '0'
      ? skipToken
      : { accountId, chainId: option.chainId, coinType: option.coin },
  )
  const confirmedTransactions = React.useMemo(
    () =>
      transactions?.filter(
        ({ txHash, txStatus }) =>
          txHash && txStatus === BraveWallet.TransactionStatus.Confirmed,
      ) ?? [],
    [transactions],
  )
  const txHashes = React.useMemo(
    () =>
      receiptAddress
        ? confirmedTransactions
            .filter((tx) => isAboutReceipt(tx, receiptAddress))
            .map(({ txHash }) => txHash)
        : [],
    [confirmedTransactions, receiptAddress],
  )
  const { data: moves } = useGetEarnMovesQuery(
    txHashes.length && txHashes.length <= MAX_TRANSACTIONS
      ? { optionId: option.id, address: accountId.address, txHashes }
      : skipToken,
  )

  // computed
  if (receiptAddress) {
    return moves
      && areSharesExplained(
        BigInt(shares),
        { amount: BigInt(moves.amount), shares: BigInt(moves.shares) },
        txHashes.length,
      )
      ? getPositive(BigInt(deposited) - BigInt(moves.amount))
      : undefined
  }

  let earned = BigInt(0)
  for (const { address, lamports } of stakes) {
    const stakeTransaction = confirmedTransactions.find(
      (tx) =>
        tx.txDataUnion.solanaTxData?.toWalletAddress === address
        && getEarnAction(tx)?.type === 'deposit',
    )
    const amount = stakeTransaction && getEarnAction(stakeTransaction)?.amount
    if (!amount) {
      return undefined
    }
    earned += BigInt(lamports) - BigInt(amount)
  }
  return getPositive(earned)
}
