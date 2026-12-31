// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet, SerializableTransactionInfo } from '../constants/types'

// constants
import { MAX_UINT256 } from '../common/constants/magics'

// options
import { EARN_OPTIONS, EarnOption } from '../options/earn_options'

// utils
import { decodeCall, encodeCall, isSameAddress } from './abi_utils'
import { isEarnEnabled } from './feature_utils'
import { hexStrToNumberArray, numberArrayToHexStr } from './hex-utils'

/** A call of a contract on Ethereum. */
export interface EarnCall {
  to: string
  /** Amount of the coin of the network. */
  value: string
  data: number[]
}

/** What a transaction does with coins that earn. */
export interface EarnAction {
  option: EarnOption
  type: 'deposit' | 'stop' | 'withdraw'
  /** Undefined if everything is withdrawn, or if a stake is stopped. */
  amount?: string
  /** Only for Solana. */
  validatorAddress?: string
}

/** Functions of the contracts. */
export const SELECTORS = {
  // ERC-20
  balanceOf: '70a08231',
  totalSupply: '18160ddd',
  // Aave
  getReserveData: '35ea6a75',
  scaledBalanceOf: '1da24f3e',
  supply: '617ba037',
  withdraw: '69328dec',
  // Lido
  getLastFinalizedRequestId: '4f069a13',
  getWithdrawalStatus: 'b8c4b85a',
  isStakingPaused: '1ea7ca89',
  sharesOf: 'f5eb42dc',
  submit: 'a1903eab',
  // ERC-4626 and Sky
  convertToAssets: '07a2d13a',
  deposit: '6e553f65',
  redeem: 'ba087652',
  ssr: '03607ceb',
  withdrawAssets: 'b460af94',
  // Spark
  migrateDaiToSusds: '68dea913',
}

export const getDepositCall = (
  option: EarnOption,
  amount: string,
  address: string,
): EarnCall => {
  const { assetAddress, contractAddress, id, placeId } = option
  const data =
    placeId === 'lido'
      ? encodeCall(SELECTORS.submit, '0')
      : placeId === 'aave'
        ? encodeCall(SELECTORS.supply, assetAddress, amount, address, '0')
        : id === 'dai'
          ? encodeCall(SELECTORS.migrateDaiToSusds, address, amount)
          : encodeCall(SELECTORS.deposit, amount, address)
  return {
    to: contractAddress,
    value: placeId === 'lido' ? `0x${BigInt(amount).toString(16)}` : '0x0',
    data: hexStrToNumberArray(data),
  }
}

/**
 * Withdraws everything if there is no `amount`. Lido isn't supported, because
 * its queue takes days. Users can swap stETH instead.
 */
export const getWithdrawCall = (
  option: EarnOption,
  amount: string | undefined,
  address: string,
  shares: string,
): EarnCall => {
  const data =
    option.placeId === 'aave'
      ? encodeCall(
          SELECTORS.withdraw,
          option.assetAddress,
          amount ?? MAX_UINT256,
          address,
        )
      : amount
        ? encodeCall(SELECTORS.withdrawAssets, amount, address, address)
        : encodeCall(SELECTORS.redeem, shares, address, address)
  return {
    to: option.contractAddress,
    value: '0x0',
    data: hexStrToNumberArray(data),
  }
}

/** Only knows calls that give everything to the account that makes them. */
const parseEarnCall = (
  { to, value, data }: EarnCall,
  address: string,
): EarnAction | undefined => {
  const { args, selector } = decodeCall(data)
  const isOwn = (...indexes: number[]) =>
    indexes.every((index) => isSameAddress(args[index], address))
  const options = EARN_OPTIONS.filter(
    ({ contractAddress }) => contractAddress.toLowerCase() === to.toLowerCase(),
  )
  const option =
    options.find(({ assetAddress }) => isSameAddress(args[0], assetAddress))
    ?? options[0]
  if (!option) {
    return undefined
  }

  switch (`${option.placeId} ${selector}`) {
    case `lido ${SELECTORS.submit}`:
      return { option, type: 'deposit', amount: BigInt(value).toString() }
    case `aave ${SELECTORS.supply}`:
      return isSameAddress(args[0], option.assetAddress) && isOwn(2)
        ? { option, type: 'deposit', amount: args[1].toString() }
        : undefined
    case `aave ${SELECTORS.withdraw}`:
      return isSameAddress(args[0], option.assetAddress) && isOwn(2)
        ? {
            option,
            type: 'withdraw',
            amount:
              args[1] === BigInt(MAX_UINT256) ? undefined : args[1].toString(),
          }
        : undefined
    case `sky ${SELECTORS.migrateDaiToSusds}`:
      return isOwn(0) && args.length === 2
        ? { option, type: 'deposit', amount: args[1].toString() }
        : undefined
    case `sky ${SELECTORS.deposit}`:
      return isOwn(1)
        ? { option, type: 'deposit', amount: args[0].toString() }
        : undefined
    case `sky ${SELECTORS.withdrawAssets}`:
      return isOwn(1, 2)
        ? { option, type: 'withdraw', amount: args[0].toString() }
        : undefined
    case `sky ${SELECTORS.redeem}`:
      return isOwn(1, 2) ? { option, type: 'withdraw' } : undefined
    default:
      return undefined
  }
}

const parseStakeTransaction = ({
  instructions,
  lamports,
}: {
  instructions: BraveWallet.SolanaInstruction[]
  lamports: string | bigint
}): EarnAction | undefined => {
  const option = EARN_OPTIONS.find(({ placeId }) => placeId === 'solana')!
  for (const { accountMetas, data, programId } of instructions) {
    if (programId !== BraveWallet.SOLANA_STAKE_PROGRAM_ID) {
      continue
    }
    // Numbers are little-endian, all instructions have a number below 256.
    switch (data[0]) {
      case BraveWallet.SolanaStakeInstruction.kDelegateStake:
        return {
          option,
          type: 'deposit',
          amount: lamports.toString(),
          validatorAddress: accountMetas[1]?.pubkey,
        }
      case BraveWallet.SolanaStakeInstruction.kDeactivate:
        return { option, type: 'stop' }
      case BraveWallet.SolanaStakeInstruction.kWithdraw:
        return {
          option,
          type: 'withdraw',
          amount: BigInt(
            `0x${numberArrayToHexStr(data.slice(4, 12).reverse())}`,
          ).toString(),
        }
    }
  }
  return undefined
}

/**
 * Tells what a transaction does with coins that earn. The wallet only vouches
 * for its own transactions, not for those of a site.
 */
export const getEarnAction = ({
  chainId,
  dappOriginInfo,
  fromAccountId,
  txDataUnion: { ethTxData, ethTxData1559, solanaTxData },
  txType,
}: Pick<
  SerializableTransactionInfo | BraveWallet.TransactionInfo,
  'chainId' | 'dappOriginInfo' | 'fromAccountId' | 'txDataUnion' | 'txType'
>): EarnAction | undefined => {
  if (dappOriginInfo || !isEarnEnabled()) {
    return undefined
  }
  if (txType === BraveWallet.TransactionType.SolanaStake && solanaTxData) {
    return parseStakeTransaction(solanaTxData)
  }
  const baseData = ethTxData1559?.baseData ?? ethTxData
  return baseData && chainId === BraveWallet.MAINNET_CHAIN_ID
    ? parseEarnCall(baseData, fromAccountId.address)
    : undefined
}
