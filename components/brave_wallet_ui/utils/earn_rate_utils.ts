// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// utils
import { decodeWords } from './abi_utils'

/** Aave and Sky store fractions as a multiple of this. */
export const RAY = BigInt(10) ** BigInt(27)
export const SECONDS_PER_YEAR = 365 * 24 * 60 * 60

/** What a place says about itself. Whatever can't be read is undefined. */
export interface EarnRate {
  /** What a deposit gains if nothing changes, 0.03 for 3%. */
  perYear?: number
  /** Tells if the place takes deposits at the moment. */
  isOpen?: boolean
  /** What can be deposited at most. Only for Aave, which has a limit. */
  room?: string
  /** What can be withdrawn at most. Only for Aave, which lends the rest. */
  cash?: string
  /** How long ago people asked who get their coins now. Only for Lido. */
  waitingSeconds?: number
  /** Only for Solana. */
  staking?: SolanaStaking
}

const compound = (rate: number, periodsPerYear: number) =>
  Math.expm1(Math.log1p(rate) * periodsPerYear)

/** Reads the answer to `getReserveData`. The supply is all deposits together. */
export const parseAaveReserve = (hex: string, supply: bigint): EarnRate => {
  const words = decodeWords(hex)
  const [settings, index, ratePerYear] = words
  const getSetting = (firstBit: number, bitCount: number) =>
    (settings >> BigInt(firstBit)) % (BigInt(1) << BigInt(bitCount))
  const [isActive, isFrozen, isPaused] = [56, 57, 60].map(
    (bit) => getSetting(bit, 1) === BigInt(1),
  )
  // Zero if there is no limit.
  const limit = getSetting(116, 36) * BigInt(10) ** getSetting(48, 8)
  // What Aave earned for itself counts too.
  const room = limit - supply - (words[12] * index) / RAY
  return {
    perYear: compound(
      Number(ratePerYear) / Number(RAY) / SECONDS_PER_YEAR,
      SECONDS_PER_YEAR,
    ),
    isOpen: isActive && !isFrozen && !isPaused && (!limit || room > BigInt(0)),
    room: limit ? room.toString() : undefined,
  }
}

/** `TokenRebased`, which Lido emits once a day. */
export const LIDO_REPORT_EVENT =
  '0xff08c3ef606d198e316ef5b822193c489965899eb4e3c248cea1a4626c3eda50'

/** Reads the data of that event. */
export const parseLidoReport = (hex: string): number => {
  const [seconds, sharesBefore, etherBefore, sharesAfter, etherAfter] =
    decodeWords(hex)
  const precision = BigInt(10) ** BigInt(18)
  const growth =
    (etherAfter * sharesBefore * precision) / (sharesAfter * etherBefore)
    - precision
  return compound(
    Number(growth) / Number(precision),
    SECONDS_PER_YEAR / Number(seconds),
  )
}

/** Reads the answer to `ssr`, by which the savings grow every second. */
export const parseSkyRate = (hex: string): number =>
  compound(Number(BigInt(hex) - RAY) / Number(RAY), SECONDS_PER_YEAR)

// Solana

const MAX_COMMISSION_PERCENT = 5
const MIN_SHARE_OF_AVERAGE_RATE = 0.95
// Larger validators have enough influence on the network already.
const MAX_VALIDATOR_STAKE_LAMPORTS = 1_000_000 * 1e9
const MIN_VALIDATOR_EPOCHS = 5

/** The parts of an answer to `getVoteAccounts` that matter here. */
export interface SolanaVoteAccount {
  votePubkey: string
  activatedStake: number
  commission: number
  /** Epoch, credits at its end, credits at its start. */
  epochCredits: Array<[number, number, number]>
}

/** Somebody who stakes SOL for others. */
export interface SolanaValidator {
  address: string
  /** What the validator keeps, in percent. */
  commission: number
  rate: number
}

/** What people need to know before they stake SOL. */
export interface SolanaStaking {
  /** Only those that are good enough to be offered. Can be empty. */
  validators: SolanaValidator[]
  secondsUntilNextEpoch: number
  minimumStake: string
  /** Every stake needs an account of its own. This comes back at the end. */
  accountDeposit: string
}

/**
 * Finds validators that earn about as much as the average one, keep little, and
 * aren't among the largest.
 */
export const getGoodValidators = (
  voteAccounts: SolanaVoteAccount[],
  epoch: number,
  epochsPerYear: number,
): SolanaValidator[] => {
  const accounts = voteAccounts
    .filter(({ activatedStake }) => activatedStake > 0)
    .map((account) => {
      // Credits are what the stake of a validator earned, in lamports.
      const [, end, start] = account.epochCredits.find(
        ([creditsEpoch]) => creditsEpoch === epoch - 1,
      ) ?? [0, 0, 0]
      return { ...account, earned: end - start }
    })
  const averageRate =
    accounts.reduce((sum, { earned }) => sum + earned, 0)
    / accounts.reduce((sum, { activatedStake }) => sum + activatedStake, 0)
  return accounts
    .filter(
      ({ activatedStake, commission, earned, epochCredits }) =>
        earned / activatedStake >= MIN_SHARE_OF_AVERAGE_RATE * averageRate
        && commission <= MAX_COMMISSION_PERCENT
        && activatedStake <= MAX_VALIDATOR_STAKE_LAMPORTS
        && epochCredits.length >= MIN_VALIDATOR_EPOCHS,
    )
    .map(({ activatedStake, commission, earned, votePubkey }) => ({
      address: votePubkey,
      commission,
      rate: compound(
        // More than the average is luck, or a stake that has just changed.
        Math.min(earned / activatedStake, averageRate) * (1 - commission / 100),
        epochsPerYear,
      ),
    }))
}
