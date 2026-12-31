// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet, SerializableTransactionInfo } from '../constants/types'

// constants
import { MAINNET_USDC_CONTRACT_ADDRESS } from '../common/constants/magics'

// utils
import { decodeCall, isSameAddress } from './abi_utils'
import Amount from './amount'
import { parseTokenBalance } from './balance-utils'
import { isPrivateBalanceEnabled } from './feature_utils'

/** Privacy Pools on Ethereum, the contract that takes deposits. */
export const PRIVACY_POOLS_ADDRESS =
  '0x6818809eefce719e480a7526d76bd3e561526b46'

export const USDC_DECIMALS = 6

// deposit(address asset, uint256 value, uint256 precommitment)
const DEPOSIT_SELECTOR = '0efe6a8b'

/** Formats millionths of a USDC. */
export const formatUsdc = (value: string) =>
  new Amount(value)
    .divideByDecimals(USDC_DECIMALS)
    .formatAsAsset(undefined, 'USDC')

export const parseUsdc = (text: string) =>
  parseTokenBalance(text, USDC_DECIMALS)

/** Splits an amount into the fee of the pool and what is left of it. */
export const splitShieldAmount = (
  amount: string,
  feeBps: number,
): { fee: string; rest: string } => {
  const fee = (BigInt(amount) * BigInt(feeBps)) / BigInt(10_000)
  return { fee: fee.toString(), rest: (BigInt(amount) - fee).toString() }
}

/** Returns how much USDC a call of a contract puts into the private balance. */
export const parseShieldDeposit = ({
  to,
  data,
}: {
  to: string
  data: number[]
}): string | undefined => {
  const { args, selector } = decodeCall(data)
  const [token, amount] = args
  return to.toLowerCase() === PRIVACY_POOLS_ADDRESS
    && selector === DEPOSIT_SELECTOR
    && isSameAddress(token, MAINNET_USDC_CONTRACT_ADDRESS)
    ? amount?.toString()
    : undefined
}

/**
 * Returns how much USDC a transaction puts into the private balance. A deposit
 * that a site has made doesn't count, because it can belong to somebody else.
 */
export const getShieldDeposit = ({
  dappOriginInfo,
  txDataUnion: { ethTxData1559, ethTxData },
}: Pick<
  SerializableTransactionInfo | BraveWallet.TransactionInfo,
  'dappOriginInfo' | 'txDataUnion'
>) => {
  if (dappOriginInfo || !isPrivateBalanceEnabled()) {
    return undefined
  }
  const baseData = ethTxData1559?.baseData ?? ethTxData
  return baseData && parseShieldDeposit(baseData)
}

/** One payment can only use one deposit. */
export const getMaxShieldedPayment = ({
  notes,
}: Pick<BraveWallet.ShieldedBalance, 'notes'>): string =>
  notes
    .filter(({ isApproved }) => isApproved)
    .reduce(
      (max, { value }) => (max.gt(value) ? max : new Amount(value)),
      Amount.zero(),
    )
    .format()

/** Returns the message that says why others could guess who made a payment. */
export const getShieldedPaymentWarning = (
  { notes }: Pick<BraveWallet.ShieldedBalance, 'notes'>,
  ownAddresses: string[],
  to: string,
  amount: string,
): string | undefined => {
  if (
    ownAddresses.some((address) => address.toLowerCase() === to.toLowerCase())
  ) {
    return S.BRAVE_WALLET_PRIVATE_BALANCE_OWN_ACCOUNT_WARNING
  }
  if (notes.some(({ value }) => new Amount(value).eq(amount))) {
    return S.BRAVE_WALLET_PRIVATE_BALANCE_SAME_AMOUNT_WARNING
  }
  return undefined
}
