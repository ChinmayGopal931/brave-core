// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// utils
import { encodeWords } from './abi_utils'
import {
  getGoodValidators,
  parseAaveReserve,
  parseLidoReport,
  parseSkyRate,
  SolanaVoteAccount,
} from './earn_rate_utils'

describe('earn_rate_utils', () => {
  describe('parseAaveReserve', () => {
    // USDC, with a limit of 4 billion.
    const SETTINGS = BigInt(
      '0x100000000000000000000007d00ee6b280008cda508303e8850628d21e780000',
    )
    const LIMIT_BITS = BigInt('0xfffffffff') << BigInt(116)
    const LIMIT = 4_000_000_000_000_000
    // What Aave has earned for itself.
    const TREASURY = 9_936_383_591

    const parse = (settings: bigint, supply: number) =>
      parseAaveReserve(
        encodeWords(
          settings,
          '0x3dfcd62fb6cb6e5e9c26e7c',
          '0x1cab182f4bb950f495fba2',
          ...Array(9).fill('0'),
          '0x1edf36795',
        ),
        BigInt(supply),
      )

    it('reads the rate, and how much more can be deposited', () => {
      expect(parse(SETTINGS, LIMIT - TREASURY - 5_000_000)).toEqual({
        perYear: expect.closeTo(0.03527, 5),
        isOpen: true,
        room: '5000000',
      })
    })

    it('takes no deposits if the limit is reached', () => {
      expect(parse(SETTINGS, LIMIT - TREASURY - 1).isOpen).toBe(true)
      expect(parse(SETTINGS, LIMIT - TREASURY).isOpen).toBe(false)
      expect(parse(SETTINGS, LIMIT).isOpen).toBe(false)
    })

    it('knows coins without a limit', () => {
      const { isOpen, room } = parse(SETTINGS & ~LIMIT_BITS, 2 * LIMIT)
      expect(isOpen).toBe(true)
      expect(room).toBeUndefined()
    })

    it.each([
      ['inactive', 56],
      ['frozen', 57],
      ['paused', 60],
    ])('takes no deposits of a coin that is %s', (_, bit) => {
      expect(parse(SETTINGS ^ (BigInt(1) << BigInt(bit)), 0).isOpen).toBe(false)
    })
  })

  describe('other rates', () => {
    it('reads the rate of Lido', () => {
      const report = encodeWords(
        '0x15180',
        '0x659376399387a8ff603d2',
        '0x7f4e00713c36228baf15e',
        '0x6590efbb311848a8bc046',
        '0x7f4ce5b817ea3f59b9a25',
        '0x2e9ed4ab4a2830cec',
      )
      expect(parseLidoReport(report)).toBeCloseTo(0.02335, 5)
    })

    it('reads the rate of Sky', () => {
      expect(
        parseSkyRate(encodeWords('0x33b2e3cb03a167c715dfc4f')),
      ).toBeCloseTo(0.038, 5)
    })
  })

  describe('getGoodValidators', () => {
    // The current epoch, 100, is always the last of five.
    const makeVoteAccount = (
      votePubkey: string,
      creditsPerEpoch: number,
      other?: Partial<SolanaVoteAccount>,
    ): SolanaVoteAccount => ({
      votePubkey,
      activatedStake: 100_000 * 1e9,
      commission: 0,
      epochCredits: [96, 97, 98, 99, 100].map((epoch) => [
        epoch,
        (epoch - 95) * creditsPerEpoch,
        (epoch - 96) * creditsPerEpoch,
      ]),
      ...other,
    })
    const TYPICAL = 6_000_000

    it('filters on votes, commission, history and stake size', () => {
      const validators = getGoodValidators(
        [
          makeVoteAccount('good', TYPICAL),
          makeVoteAccount('better', TYPICAL + 600_000),
          makeVoteAccount('lazy', 0.5 * TYPICAL),
          makeVoteAccount('offline', 0),
          makeVoteAccount('greedy', 2 * TYPICAL, { commission: 10 }),
          makeVoteAccount('large', 100 * TYPICAL, {
            activatedStake: 10_000_000 * 1e9,
          }),
          makeVoteAccount('unused', TYPICAL, { activatedStake: 0 }),
          makeVoteAccount('new', TYPICAL, {
            epochCredits: [[99, 1.2 * TYPICAL, 0]],
          }),
          makeVoteAccount('offline since epoch 99', TYPICAL, {
            epochCredits: [96, 97, 98, 99, 100].map((epoch) => [
              epoch,
              epoch < 99 ? TYPICAL : 0,
              0,
            ]),
          }),
          makeVoteAccount('lazier', 0.4 * TYPICAL),
          makeVoteAccount('laziest', 0.3 * TYPICAL),
        ],
        100,
      )
      expect(validators.map(({ address }) => address)).toEqual([
        'good',
        'better',
      ])
    })

    it('does not favor a smaller validator with fewer votes', () => {
      const validators = getGoodValidators(
        [
          makeVoteAccount('normal', TYPICAL, { commission: 5 }),
          makeVoteAccount('small', TYPICAL / 5, {
            activatedStake: 1_000 * 1e9,
          }),
          makeVoteAccount('also normal', TYPICAL),
        ],
        100,
      )
      expect(validators).toEqual([
        { address: 'normal', commission: 5 },
        { address: 'also normal', commission: 0 },
      ])
    })

    it('ignores the current epoch and requires the previous one', () => {
      const history = makeVoteAccount('one', TYPICAL).epochCredits
      const validators = getGoodValidators(
        [
          makeVoteAccount('ongoing', TYPICAL, {
            epochCredits: [...history.slice(0, -1), [100, 10, 0]],
          }),
          makeVoteAccount('missing', TYPICAL, {
            epochCredits: [
              [95, TYPICAL, 0],
              ...history.filter(([epoch]) => epoch !== 99),
            ],
          }),
          makeVoteAccount('only three completed', TYPICAL, {
            epochCredits: history.slice(1),
          }),
        ],
        100,
      )
      expect(validators).toEqual([{ address: 'ongoing', commission: 0 }])
    })

    it('treats equal vote performance equally below the stake cap', () => {
      const validators = getGoodValidators(
        [
          makeVoteAccount('A', 6_000_000, { commission: 2 }),
          makeVoteAccount('B', 6_000_000, {
            commission: 2,
            activatedStake: 200_000 * 1e9,
          }),
        ],
        100,
      )
      expect(validators.map(({ address }) => address).sort()).toEqual([
        'A',
        'B',
      ])
    })

    it('offers no validator if none earned vote credits last epoch', () => {
      const validators = getGoodValidators(
        [makeVoteAccount('A', 0), makeVoteAccount('B', 0)],
        100,
      )
      expect(validators).toHaveLength(0)
    })

    it('offers nobody if no validator is good enough', () => {
      expect(
        getGoodValidators(
          [makeVoteAccount('greedy', TYPICAL, { commission: 10 })],
          100,
        ),
      ).toEqual([])
    })
  })
})
