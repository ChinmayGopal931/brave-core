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

interface PrivacyPools {
  /** The contract that takes deposits. */
  entrypoint: string
  /** The pool that holds the USDC of all deposits. */
  usdcPool: string
  usdc: string
}

/** The contracts of Privacy Pools, by chain ID. */
export const PRIVACY_POOLS: Partial<Record<string, PrivacyPools>> = {
  [BraveWallet.MAINNET_CHAIN_ID]: {
    entrypoint: '0x6818809eefce719e480a7526d76bd3e561526b46',
    usdcPool: '0xb419c2867ab3cbc78921660cb95150d95a94ce86',
    usdc: MAINNET_USDC_CONTRACT_ADDRESS,
  },
  [BraveWallet.SEPOLIA_CHAIN_ID]: {
    entrypoint: '0x34a2068192b1297f2a7f85d7d8cde66f8f0921cb',
    usdcPool: '0x0b062fe33c4f1592d8ea63f9a0177fca44374c0f',
    usdc: '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238',
  },
}

export const USDC_DECIMALS = 6

// deposit(address asset, uint256 value, uint256 precommitment)
const DEPOSIT_SELECTOR = '0efe6a8b'
// ragequit((uint256[2],uint256[2][2],uint256[2],uint256[4]))
const EXIT_SELECTOR = '71235b34'
// The amount is the third public signal, after the 8 numbers of the proof.
const EXIT_AMOUNT_INDEX = 10

type Transaction = Pick<
  SerializableTransactionInfo | BraveWallet.TransactionInfo,
  'chainId' | 'dappOriginInfo' | 'txDataUnion'
>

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
export const parseShieldDeposit = (
  chainId: string,
  { to, data }: { to: string; data: number[] },
): string | undefined => {
  const pools = PRIVACY_POOLS[chainId]
  const { args, selector } = decodeCall(data)
  const [token, amount] = args
  return pools
    && to.toLowerCase() === pools.entrypoint
    && selector === DEPOSIT_SELECTOR
    && isSameAddress(token, pools.usdc)
    ? amount?.toString()
    : undefined
}

/**
 * Returns the call of a contract that a page of the wallet has made. One of a
 * site doesn't count, because it can belong to somebody else.
 */
const getOwnCall = ({
  dappOriginInfo,
  txDataUnion: { ethTxData1559, ethTxData },
}: Transaction) =>
  dappOriginInfo || !isPrivateBalanceEnabled()
    ? undefined
    : (ethTxData1559?.baseData ?? ethTxData)

/** Returns how much USDC a transaction puts into the private balance. */
export const getShieldDeposit = (transaction: Transaction) => {
  const call = getOwnCall(transaction)
  return call && parseShieldDeposit(transaction.chainId, call)
}

/** Returns how much USDC a transaction takes back from the pool in public. */
export const getShieldExit = (transaction: Transaction) => {
  const call = getOwnCall(transaction)
  const pools = PRIVACY_POOLS[transaction.chainId]
  if (!call || call.to.toLowerCase() !== pools?.usdcPool) {
    return undefined
  }
  const { args, selector } = decodeCall(call.data)
  return selector === EXIT_SELECTOR
    ? args[EXIT_AMOUNT_INDEX]?.toString()
    : undefined
}

/** Unspent deposits whose approval is pending or unknown. */
export const getRecoverableNotes = ({
  notes,
}: Pick<BraveWallet.ShieldedBalance, 'notes'>) =>
  notes.filter(({ value, isApproved }) => !isApproved && value !== '0')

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
