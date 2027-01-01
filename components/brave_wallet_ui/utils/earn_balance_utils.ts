// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import type { BraveWallet } from '../constants/types'

// constants
import { MAX_UINT64 } from '../common/constants/magics'

// options
import { EARN_OPTIONS, EarnOption, EarnOptionId } from '../options/earn_options'

// utils
import { decodeWords, isSameAddress } from './abi_utils'
import { EarnRate, RAY } from './earn_rate_utils'

/** The epoch of something that isn't planned. */
const NEVER = MAX_UINT64

/** SOL that an account gave to a validator. */
export interface SolanaStake {
  address: string
  lamports: string
  validatorAddress: string
  state: 'starting' | 'earning' | 'stopping' | 'stopped'
}

/** What an account has of a coin, and what it has in the place for it. */
export interface EarnBalance {
  optionId: EarnOptionId
  accountId: BraveWallet.AccountId
  /** What the account can deposit. */
  available: string
  /** What the account has in the place. */
  deposited: string
  /** The part of the place that is of the account. Doesn't grow by itself. */
  shares: string
  /** Only for Solana. */
  stakes: SolanaStake[]
}

/** What an account deposited. Of its stakes, only those in the states count. */
export const getEarningAmount = (
  { deposited, stakes }: Pick<EarnBalance, 'deposited' | 'stakes'>,
  states: Array<SolanaStake['state']>,
) =>
  stakes.length
    ? stakes
        .filter(({ state }) => states.includes(state))
        .reduce((sum, { lamports }) => sum + BigInt(lamports), BigInt(0))
        .toString()
    : deposited

/** The smallest and the largest deposit of an account. */
export interface DepositLimits {
  min: bigint
  max: bigint
  /** Tells that `max` is what the place still takes, not what the user has. */
  isNearlyFull: boolean
}

/** `available` is what the account has of the coin. */
export const getDepositLimits = (
  { feeReserve = '0' }: EarnOption,
  { room, staking }: EarnRate = {},
  available: string = '0',
): DepositLimits => {
  const reserve = BigInt(feeReserve) + BigInt(staking?.accountDeposit ?? 0)
  const spendable =
    BigInt(available) > reserve ? BigInt(available) - reserve : BigInt(0)
  const isNearlyFull = !!room && BigInt(room) < spendable
  return {
    min: BigInt(staking?.minimumStake ?? 0),
    max: isNearlyFull ? BigInt(room) : spendable,
    isNearlyFull,
  }
}

/** An event of a contract, as the network returns it. */
export interface EarnLog {
  address: string
  topics: string[]
  data: string
}

/** What transactions put into a place, minus what they took out. */
export interface EarnMove {
  shares: bigint
  amount: bigint
}

const EVENTS = {
  aaveMint:
    '0x458f5fa412d0f69b08dd84872b0215675cc67bc1d5b6fd93300a1c3878b86196',
  aaveBurn:
    '0x4cf25bc1d991c17529c25213d3cc0cda295eeaad5f13f361969b12ea48015f90',
  lidoTransferShares:
    '0x9d9c909296d9c674451c0c24f02cb64981eb3b727f99865939192f880a755dcb',
  transfer:
    '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
  vaultDeposit:
    '0xdcbc1c05240f31ff3ad067ef1ee35ce4997762752e3a095284754544f4c709d7',
  vaultWithdraw:
    '0xfbde797d201c681b91056529119e0b02407c7bb96a4a2c75c01fc9667232c8db',
}

/** Sums up what the events of transactions added to an account. */
export const sumEarnMoves = (
  receiptAddress: string,
  address: string,
  logs: EarnLog[],
): EarnMove => {
  const total = { shares: BigInt(0), amount: BigInt(0) }
  for (const log of logs) {
    if (log.address.toLowerCase() !== receiptAddress.toLowerCase()) {
      continue
    }
    const words = decodeWords(log.data)
    const isOwn = (topic: number) =>
      isSameAddress(BigInt(log.topics[topic] ?? 0), address)
    const add = (sign: number, amount: bigint, shares: bigint) => {
      total.amount += BigInt(sign) * amount
      total.shares += BigInt(sign) * shares
    }
    switch (log.topics[0]) {
      // Aave adds the interest since the last event to both of its amounts.
      case EVENTS.aaveMint:
        if (isOwn(2)) {
          const amount = words[0] - words[1]
          add(1, amount, (amount * RAY) / words[2])
        }
        break
      case EVENTS.aaveBurn:
        if (isOwn(1)) {
          const amount = words[0] + words[1]
          add(-1, amount, (amount * RAY) / words[2])
        }
        break
      case EVENTS.lidoTransferShares:
        add(isOwn(2) ? 1 : isOwn(1) ? -1 : 0, BigInt(0), words[0])
        break
      case EVENTS.transfer:
        // Only stETH counts in the coin that was put in.
        if (EARN_OPTIONS.some((option) => isLidoReceipt(option, log.address))) {
          add(isOwn(2) ? 1 : isOwn(1) ? -1 : 0, words[0], BigInt(0))
        }
        break
      case EVENTS.vaultDeposit:
        if (isOwn(2)) {
          add(1, words[0], words[1])
        }
        break
      case EVENTS.vaultWithdraw:
        if (isOwn(3)) {
          add(-1, words[0], words[1])
        }
        break
    }
  }
  return total
}

const isLidoReceipt = ({ placeId, receipt }: EarnOption, address: string) =>
  placeId === 'lido' && receipt?.address.toLowerCase() === address.toLowerCase()

/**
 * Tells if the known transactions explain all shares of an account. If not,
 * nobody knows what it earned. Every transaction rounds a little.
 */
export const areSharesExplained = (
  shares: bigint,
  move: EarnMove,
  transactionCount: number,
) => {
  const difference = shares - move.shares
  const tolerance = BigInt(2 * transactionCount)
  return difference <= tolerance && -difference <= tolerance
}

/** The parts of a stake account that matter here. */
export interface SolanaStakeAccount {
  pubkey: string
  account: {
    lamports: number
    data: {
      parsed: {
        info: {
          stake?: {
            delegation: {
              activationEpoch: string
              deactivationEpoch: string
              voter: string
            }
          } | null
        }
      }
    }
  }
}

/** Stakes start and stop when an epoch ends. */
export const parseSolanaStake = (
  { account, pubkey }: SolanaStakeAccount,
  epoch: number,
): SolanaStake => {
  const delegation = account.data.parsed.info.stake?.delegation
  const getState = () => {
    if (!delegation) {
      return 'stopped'
    }
    const { activationEpoch, deactivationEpoch } = delegation
    if (deactivationEpoch !== NEVER) {
      return deactivationEpoch === activationEpoch
        || Number(deactivationEpoch) < epoch
        ? 'stopped'
        : 'stopping'
    }
    return activationEpoch !== NEVER && Number(activationEpoch) >= epoch
      ? 'starting'
      : 'earning'
  }
  return {
    address: pubkey,
    lamports: account.lamports.toString(),
    validatorAddress: delegation?.voter ?? '',
    state: getState(),
  }
}
