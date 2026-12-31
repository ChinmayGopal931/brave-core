// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// constants
import { MAX_UINT256, MAX_UINT64 } from '../common/constants/magics'

// utils
import Amount from './amount'
import { formatTokenBalanceWithSymbol } from './balance-utils'
import { computeFiatAmount, getTokenPriceFromRegistry } from './pricing-utils'

/** The code of an account that acts through a contract (EIP-7702). */
const DELEGATION_PREFIX = '0xef0100'

// Some tokens (UNI, COMP) store amounts in 96 bits, and Permit2 in 160.
const MAX_UINT96 = '0xffffffffffffffffffffffff'
const MAX_UINT160 = '0xffffffffffffffffffffffffffffffffffffffff'

// The networks that eth_allowance_manager.cc searches.
const SEARCHED_ETH_CHAIN_IDS = [
  BraveWallet.MAINNET_CHAIN_ID,
  BraveWallet.POLYGON_MAINNET_CHAIN_ID,
  BraveWallet.AVALANCHE_MAINNET_CHAIN_ID,
  BraveWallet.CELO_MAINNET_CHAIN_ID,
  BraveWallet.ARBITRUM_MAINNET_CHAIN_ID,
  BraveWallet.OPTIMISM_MAINNET_CHAIN_ID,
  BraveWallet.BASE_MAINNET_CHAIN_ID,
  BraveWallet.BNB_SMART_CHAIN_MAINNET_CHAIN_ID,
]

/** Permission to take a token from an account. */
export interface TokenApproval {
  accountId: BraveWallet.AccountId
  chainId: string
  /** The contract of the token, or its mint on Solana. */
  tokenAddress: string
  spenderAddress: string
  /** How much the spender may still take. */
  allowance: string
  /** How much the account has. Empty if unknown. */
  balance: string
  /** Set on Solana, where permission is given for a token account. */
  solanaDelegate?: BraveWallet.SolanaTokenDelegate
}

/** Permission to act for an account (EIP-7702). */
export interface AccountDelegation {
  accountId: BraveWallet.AccountId
  chainId: string
  contractAddress: string
}

/** What the approvals of a group have in common. */
export type TokenApprovalGroupBy = 'spenderAddress' | 'tokenAddress'

interface TokenApprovalGroup {
  key: string
  approvals: TokenApproval[]
}

/** Tells if approvals that were given in another wallet can't be found. */
export const isUnsearchedNetwork = ({
  chainId,
  coin,
}: Pick<BraveWallet.NetworkInfo, 'chainId' | 'coin'>) =>
  coin === BraveWallet.CoinType.ETH && !SEARCHED_ETH_CHAIN_IDS.includes(chainId)

/** Returns the address in the last 20 bytes of a log topic. */
export const getAddressFromTopic = (topic: string) => '0x' + topic.slice(-40)

export const getTokenApprovalKey = ({
  accountId,
  chainId,
  tokenAddress,
  spenderAddress,
  solanaDelegate,
}: Pick<
  TokenApproval,
  'accountId' | 'chainId' | 'tokenAddress' | 'spenderAddress' | 'solanaDelegate'
>) => {
  const key = [
    accountId.uniqueKey,
    chainId,
    tokenAddress,
    spenderAddress,
    // An account can have more than one token account for the same token.
    solanaDelegate?.tokenAccount,
  ].join('_')
  return solanaDelegate ? key : key.toLowerCase()
}

export const isUnlimitedAllowance = ({
  allowance,
  solanaDelegate,
}: Pick<TokenApproval, 'allowance' | 'solanaDelegate'>) => {
  const amount = new Amount(allowance)
  return (
    amount.gte(new Amount(solanaDelegate ? MAX_UINT64 : MAX_UINT256).div(2))
    || amount.eq(MAX_UINT96)
    || amount.eq(MAX_UINT160)
  )
}

/** Returns how much the spender could take right now. */
export const getAmountAtRisk = ({
  allowance,
  balance,
}: Pick<TokenApproval, 'allowance' | 'balance'>) =>
  new Amount(allowance).lt(balance) ? allowance : balance

/**
 * Leaves out the amount if it or the decimals of the token are unknown. They
 * are also unknown if they are 0: that is what the wallet gives a token if its
 * contract doesn't answer.
 */
export const formatTokenAmount = (
  amount: string,
  decimals: number | undefined,
  symbol: string,
) =>
  amount && decimals
    ? formatTokenBalanceWithSymbol(amount, decimals, symbol)
    : symbol

/**
 * Adds up the value of what spenders could take. The sum isn't exact if the
 * amount or the price of a token is unknown.
 */
export const sumFiatAtRisk = (
  amountsAtRisk: { token?: BraveWallet.BlockchainToken; value: string }[],
  spotPrices: BraveWallet.AssetPrice[] | undefined,
) => {
  const fiatAmounts = amountsAtRisk.map(({ token, value }) => {
    if (new Amount(value).isZero()) {
      return Amount.zero()
    }
    return token && getTokenPriceFromRegistry(spotPrices, token)
      ? computeFiatAmount({ spotPrices, value, token })
      : Amount.empty()
  })
  return {
    sum: fiatAmounts.reduce((sum, amount) => sum.plus(amount), Amount.zero()),
    isExact: fiatAmounts.every((amount) => !amount.isUndefined()),
  }
}

/** Adds up what all spenders may take, for every token of an account. */
export const mergeTokenApprovals = (approvals: TokenApproval[]) => {
  const merged = new Map<string, TokenApproval>()
  for (const approval of approvals) {
    const key = getTokenApprovalKey({ ...approval, spenderAddress: '' })
    const other = merged.get(key)
    merged.set(
      key,
      other
        ? {
            ...approval,
            allowance: new Amount(approval.allowance)
              .plus(other.allowance)
              .toHex(),
            // A node can refuse one of the two requests.
            balance: approval.balance || other.balance,
          }
        : approval,
    )
  }
  return [...merged.values()]
}

export const groupTokenApprovals = (
  approvals: TokenApproval[],
  groupBy: TokenApprovalGroupBy,
): TokenApprovalGroup[] => {
  const groups = new Map<string, TokenApproval[]>()
  for (const approval of approvals) {
    const address = approval[groupBy]
    const key = `${approval.chainId}_${approval.solanaDelegate ? address : address.toLowerCase()}`
    groups.set(key, [...(groups.get(key) ?? []), approval])
  }
  return [...groups].map(([key, groupApprovals]) => ({
    key,
    approvals: groupApprovals,
  }))
}

/** Returns the contract that an account with this code acts through. */
export const getDelegationContract = (byteCode: string) =>
  byteCode.startsWith(DELEGATION_PREFIX)
    ? '0x' + byteCode.slice(DELEGATION_PREFIX.length)
    : undefined
