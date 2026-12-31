// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import type WalletApiProxy from '$wallet/common/wallet_api_proxy'
import type { EarnLog } from '$wallet/utils/earn_balance_utils'

// options
import { EarnOption, getEarnOption } from '$wallet/options/earn_options'

// utils
import { decodeWords } from '$wallet/utils/abi_utils'
import { SELECTORS } from '$wallet/utils/earn_transaction_utils'
import {
  EarnRate,
  getGoodValidators,
  LIDO_REPORT_EVENT,
  parseAaveReserve,
  parseLidoReport,
  parseSkyRate,
  SECONDS_PER_YEAR,
  SolanaVoteAccount,
} from '$wallet/utils/earn_rate_utils'
import {
  callContract,
  readFromNetwork,
  STAKE_ACCOUNT_SIZE,
} from './earn_network'

const LIDO_QUEUE_ADDRESS = '0x889edC2eDab5f40e902b864aD4d7AdE8E412F9B1'
// 30 hours. Lido reports once a day, but not always at the same time.
const LIDO_REPORT_MAX_AGE_BLOCKS = 9000

const DEFAULT_SECONDS_PER_SLOT = 0.2

/** Asks a place on Ethereum. */
export async function getEarnRate(
  api: WalletApiProxy,
  option: EarnOption,
): Promise<EarnRate> {
  switch (option.placeId) {
    case 'aave':
      return getAaveRate(api, option)
    case 'lido':
      return getLidoRate(api, option)
    case 'sky':
      return getSkyRate(api, option)
    default:
      throw new Error(`Unknown place: ${option.placeId}`)
  }
}

async function getAaveRate(
  api: WalletApiProxy,
  option: EarnOption,
): Promise<EarnRate> {
  const { assetAddress, contractAddress, receipt } = option
  const receiptAddress = receipt?.address ?? ''
  const [reserve, supply, cash] = await Promise.all([
    callContract(
      api,
      option,
      contractAddress,
      SELECTORS.getReserveData,
      assetAddress,
    ),
    callContract(api, option, receiptAddress, SELECTORS.totalSupply),
    callContract(
      api,
      option,
      assetAddress,
      SELECTORS.balanceOf,
      receiptAddress,
    ),
  ])
  return {
    ...parseAaveReserve(reserve, BigInt(supply)),
    cash: BigInt(cash).toString(),
  }
}

async function getLidoRate(
  api: WalletApiProxy,
  option: EarnOption,
): Promise<EarnRate> {
  // Without a report only the rate is unknown, so each part is read alone.
  const ignoreError = () => undefined
  const [perYear, isOpen, waitingSeconds] = await Promise.all([
    getLastLidoReport(api, option).catch(ignoreError),
    getIsLidoOpen(api, option).catch(ignoreError),
    getLidoWaitingSeconds(api, option).catch(ignoreError),
  ])
  return { perYear, isOpen, waitingSeconds }
}

async function getLastLidoReport(api: WalletApiProxy, option: EarnOption) {
  const latestBlock = BigInt(
    await readFromNetwork<string>(api, option, 'eth_blockNumber'),
  )
  const firstBlock = latestBlock - BigInt(LIDO_REPORT_MAX_AGE_BLOCKS)
  const logs = await readFromNetwork<EarnLog[]>(api, option, 'eth_getLogs', [
    {
      address: option.contractAddress,
      topics: [LIDO_REPORT_EVENT],
      fromBlock: `0x${firstBlock.toString(16)}`,
      toBlock: 'latest',
    },
  ])
  return parseLidoReport(logs[logs.length - 1].data)
}

async function getIsLidoOpen(api: WalletApiProxy, option: EarnOption) {
  const isPaused = await callContract(
    api,
    option,
    option.contractAddress,
    SELECTORS.isStakingPaused,
  )
  return BigInt(isPaused) === BigInt(0)
}

async function getLidoWaitingSeconds(api: WalletApiProxy, option: EarnOption) {
  const lastPaidRequestId = await callContract(
    api,
    option,
    LIDO_QUEUE_ADDRESS,
    SELECTORS.getLastFinalizedRequestId,
  )
  const requests = decodeWords(
    await callContract(
      api,
      option,
      LIDO_QUEUE_ADDRESS,
      SELECTORS.getWithdrawalStatus,
      // An array with one element.
      '32',
      '1',
      lastPaidRequestId,
    ),
  )
  const requestedAt = Number(requests[5])
  return Date.now() / 1000 - requestedAt
}

async function getSkyRate(
  api: WalletApiProxy,
  option: EarnOption,
): Promise<EarnRate> {
  const rate = await callContract(
    api,
    option,
    option.receipt?.address ?? '',
    SELECTORS.ssr,
  )
  return { perYear: parseSkyRate(rate), isOpen: true }
}

export async function getSolanaRate(api: WalletApiProxy): Promise<EarnRate> {
  const option = getEarnOption('sol')
  const [
    { current },
    { epoch, slotIndex, slotsInEpoch },
    samples,
    minimumStake,
    accountDeposit,
  ] = await Promise.all([
    readFromNetwork<{ current: SolanaVoteAccount[] }>(
      api,
      option,
      'getVoteAccounts',
    ),
    readFromNetwork<{ epoch: number; slotIndex: number; slotsInEpoch: number }>(
      api,
      option,
      'getEpochInfo',
    ),
    readFromNetwork<Array<{ numSlots: number; samplePeriodSecs: number }>>(
      api,
      option,
      'getRecentPerformanceSamples',
      [60],
    ),
    readFromNetwork<{ value: number }>(
      api,
      option,
      'getStakeMinimumDelegation',
    ),
    readFromNetwork<number>(api, option, 'getMinimumBalanceForRentExemption', [
      STAKE_ACCOUNT_SIZE,
    ]),
  ])
  const slots = samples.reduce((sum, { numSlots }) => sum + numSlots, 0)
  const seconds = samples.reduce(
    (sum, { samplePeriodSecs }) => sum + samplePeriodSecs,
    0,
  )
  const secondsPerSlot = slots ? seconds / slots : DEFAULT_SECONDS_PER_SLOT
  const validators = getGoodValidators(
    current,
    epoch,
    SECONDS_PER_YEAR / (slotsInEpoch * secondsPerSlot),
  )
  const rates = validators.map(({ rate }) => rate).sort((a, b) => a - b)
  return {
    perYear: rates[Math.floor(rates.length / 2)],
    isOpen: validators.length > 0,
    staking: {
      validators,
      secondsUntilNextEpoch: (slotsInEpoch - slotIndex) * secondsPerSlot,
      minimumStake: minimumStake.value.toString(),
      accountDeposit: accountDeposit.toString(),
    },
  }
}
