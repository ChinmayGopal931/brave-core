// Copyright (c) 2022 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// you can obtain one at https://mozilla.org/MPL/2.0/.

import { pickRandom, unbiasedRandom } from './random-utils'

describe('unbiasedRandom()', () => {
  test('generates a random number between 0 and 99', () => {
    const float = unbiasedRandom(0, 99)
    expect(float).toBeGreaterThanOrEqual(0)
    expect(float).toBeLessThanOrEqual(99)
  })

  test('generates a random number between 50 and 60', () => {
    const float = unbiasedRandom(50, 60)
    expect(float).toBeGreaterThanOrEqual(50)
    expect(float).toBeLessThanOrEqual(60)
  })
})

describe('pickRandom()', () => {
  test('picks different items', () => {
    const picked = pickRandom([1, 2, 3, 4, 5], 3)
    expect(new Set(picked).size).toBe(3)
  })

  test('picks every item if there are not enough', () => {
    expect(pickRandom([1, 2], 3).sort()).toEqual([1, 2])
    expect(pickRandom([], 3)).toEqual([])
  })
})
