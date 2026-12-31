// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import type WalletApiProxy from '$wallet/common/wallet_api_proxy'

// options
import { getEarnOption } from '$wallet/options/earn_options'

// utils
import { encodeCall, encodeWords } from '$wallet/utils/abi_utils'
import { SELECTORS } from '$wallet/utils/earn_transaction_utils'
import { getEarnRate, getSolanaRate } from './earn_rates'

const LIDO_ANSWERS: Record<string, unknown> = {
  eth_blockNumber: '0x1700000',
  eth_getLogs: [
    {
      data: encodeWords(
        '0x15180',
        '0x659376399387a8ff603d2',
        '0x7f4e00713c36228baf15e',
        '0x6590efbb311848a8bc046',
        '0x7f4ce5b817ea3f59b9a25',
      ),
    },
  ],
  [SELECTORS.isStakingPaused]: encodeWords('0'),
  [SELECTORS.getLastFinalizedRequestId]: encodeWords('0x5'),
  [SELECTORS.getWithdrawalStatus]: encodeWords(
    '0x20',
    '1',
    '0',
    '0',
    '0',
    '0x3e8',
  ),
}

const AAVE_ANSWERS: Record<string, unknown> = {
  [SELECTORS.getReserveData]: encodeWords(
    // At most 4 billion USDC.
    '0x100000000000000000000007d00ee6b280008cda508303e8850628d21e780000',
    '0x3dfcd62fb6cb6e5e9c26e7c',
    '0x1cab182f4bb950f495fba2',
    ...Array(12).fill('0'),
  ),
  // 3.9 billion USDC.
  [SELECTORS.totalSupply]: encodeWords('0xddb07829fc000'),
  [SELECTORS.balanceOf]: encodeWords('0x3e8'),
}

const SOLANA_ANSWERS: Record<string, unknown> = {
  getVoteAccounts: {
    current: [0, 1, 2, 4].map((commission) => ({
      votePubkey: `validator ${commission}`,
      activatedStake: 100_000 * 1e9,
      commission,
      epochCredits: [94, 95, 96, 97, 98, 99].map((epoch) => [
        epoch,
        (epoch - 93) * 14_650_000_000,
        (epoch - 94) * 14_650_000_000,
      ]),
    })),
  },
  getEpochInfo: { epoch: 100, slotIndex: 422_000, slotsInEpoch: 432_000 },
  getRecentPerformanceSamples: [
    { numSlots: 230, samplePeriodSecs: 60 },
    { numSlots: 250, samplePeriodSecs: 60 },
  ],
  getStakeMinimumDelegation: { value: 1_000_000_000 },
  getMinimumBalanceForRentExemption: 2_282_880,
}

/** Answers with an error if there is no answer to a question. */
const makeApi = (answers: Record<string, unknown>) =>
  ({
    jsonRpcService: {
      readFromNetwork: async (
        _chainId: string,
        _coin: number,
        method: string,
        params: string,
      ) => {
        const question =
          method === 'eth_call'
            ? JSON.parse(params)[0].data.slice(2, 10)
            : method
        return {
          errorMessage: question in answers ? '' : 'No answer',
          result: JSON.stringify(answers[question]),
        }
      },
    },
  }) as unknown as WalletApiProxy

describe('getEarnRate', () => {
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(5_000_000)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('reads the rate and both limits of Aave', async () => {
    expect(
      await getEarnRate(makeApi(AAVE_ANSWERS), getEarnOption('usdc')),
    ).toEqual({
      perYear: expect.closeTo(0.03527, 5),
      isOpen: true,
      room: '100000000000000',
      cash: '1000',
    })
  })

  it.each(Object.keys(AAVE_ANSWERS))(
    "doesn't guess if Aave doesn't answer %s",
    async (selector) => {
      const { [selector]: _, ...answers } = AAVE_ANSWERS
      await expect(
        getEarnRate(makeApi(answers), getEarnOption('usdc')),
      ).rejects.toThrow('No answer')
    },
  )

  it('asks Aave about the coin that earns', async () => {
    const api = makeApi(AAVE_ANSWERS)
    const readFromNetwork = jest.spyOn(api.jsonRpcService, 'readFromNetwork')
    const option = getEarnOption('usdt')
    const { assetAddress, contractAddress } = option
    const receiptAddress = option.receipt!.address
    await getEarnRate(api, option)
    expect(
      readFromNetwork.mock.calls.map(
        (args: string[]) => JSON.parse(args[3])[0],
      ),
    ).toEqual([
      {
        to: contractAddress,
        data: encodeCall(SELECTORS.getReserveData, assetAddress),
      },
      { to: receiptAddress, data: encodeCall(SELECTORS.totalSupply) },
      // What nobody borrows stays there.
      {
        to: assetAddress,
        data: encodeCall(SELECTORS.balanceOf, receiptAddress),
      },
    ])
  })

  it('reads the rate of Sky', async () => {
    const answers = {
      [SELECTORS.ssr]: encodeWords('0x33b2e3cb03a167c715dfc4f'),
    }
    expect(await getEarnRate(makeApi(answers), getEarnOption('usds'))).toEqual({
      perYear: expect.closeTo(0.038, 5),
      isOpen: true,
    })
    await expect(
      getEarnRate(makeApi({}), getEarnOption('usds')),
    ).rejects.toThrow('No answer')
  })

  it('reads the rate, the pause and the queue of Lido', async () => {
    expect(
      await getEarnRate(makeApi(LIDO_ANSWERS), getEarnOption('eth')),
    ).toEqual({
      perYear: expect.closeTo(0.02335, 5),
      isOpen: true,
      waitingSeconds: 4000,
    })
  })

  it('only misses the rate of Lido if there is no report', async () => {
    const api = makeApi({ ...LIDO_ANSWERS, eth_getLogs: [] })
    expect(await getEarnRate(api, getEarnOption('eth'))).toEqual({
      perYear: undefined,
      isOpen: true,
      waitingSeconds: 4000,
    })
  })

  it('takes no deposits while Lido pauses them', async () => {
    const { isOpen } = await getEarnRate(
      makeApi({
        ...LIDO_ANSWERS,
        [SELECTORS.isStakingPaused]: encodeWords('1'),
      }),
      getEarnOption('eth'),
    )
    expect(isOpen).toBe(false)
  })

  it("doesn't open Lido if the pause can't be read", async () => {
    const { [SELECTORS.isStakingPaused]: _, ...answers } = LIDO_ANSWERS
    const { isOpen, perYear } = await getEarnRate(
      makeApi(answers),
      getEarnOption('eth'),
    )
    expect(isOpen).toBeUndefined()
    expect(perYear).toBeDefined()
  })
})

describe('getSolanaRate', () => {
  it('reads who takes stakes, and the rules for a stake', async () => {
    const { isOpen, perYear, staking } = await getSolanaRate(
      makeApi(SOLANA_ANSWERS),
    )
    expect(isOpen).toBe(true)
    expect(staking).toEqual({
      validators: [0, 1, 2, 4].map((commission) =>
        expect.objectContaining({ address: `validator ${commission}` }),
      ),
      // 10,000 slots of 0.25 seconds.
      secondsUntilNextEpoch: 2500,
      minimumStake: '1000000000',
      accountDeposit: '2282880',
    })
    expect(perYear).toBe(staking?.validators[1].rate)
    expect(perYear).toBeCloseTo(0.0433, 4)
  })

  it('expects slots of 0.2 seconds if the last ones are unknown', async () => {
    const { perYear, staking } = await getSolanaRate(
      makeApi({ ...SOLANA_ANSWERS, getRecentPerformanceSamples: [] }),
    )
    expect(staking?.secondsUntilNextEpoch).toBe(2000)
    expect(perYear).toBeCloseTo(0.0544, 4)
  })

  it('is closed without a good validator', async () => {
    const { isOpen, perYear } = await getSolanaRate(
      makeApi({ ...SOLANA_ANSWERS, getVoteAccounts: { current: [] } }),
    )
    expect(isOpen).toBe(false)
    expect(perYear).toBeUndefined()
  })
})
