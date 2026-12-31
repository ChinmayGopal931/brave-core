// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// utils
import {
  decodeCall,
  decodeWords,
  encodeCall,
  encodeWords,
  isSameAddress,
} from './abi_utils'
import { hexStrToNumberArray } from './hex-utils'

const ADDRESS = '0xAbCdef0000000000000000000000000000000001'
const ENCODED_CALL =
  '0xa9059cbb'
  + '000000000000000000000000abcdef0000000000000000000000000000000001'
  + '00000000000000000000000000000000000000000000000000000000000003e8'

describe('abi_utils', () => {
  it('encodes a call', () => {
    expect(encodeCall('a9059cbb', ADDRESS, '1000')).toBe(ENCODED_CALL)
    expect(encodeCall('a9059cbb', ADDRESS, BigInt(1000))).toBe(ENCODED_CALL)
  })

  it('decodes a call', () => {
    expect(decodeCall(hexStrToNumberArray(ENCODED_CALL))).toEqual({
      selector: 'a9059cbb',
      args: [BigInt(ADDRESS), BigInt(1000)],
    })
  })

  it('encodes the answer of a contract', () => {
    expect(encodeWords(ADDRESS, '1000')).toBe(
      ENCODED_CALL.replace('a9059cbb', ''),
    )
  })

  it('leaves out incomplete arguments', () => {
    expect(decodeWords('0x')).toEqual([])
    expect(decodeWords(`0x${'0'.repeat(63)}1${'0'.repeat(63)}`)).toEqual([
      BigInt(1),
    ])
  })

  it('compares addresses without their case', () => {
    expect(isSameAddress(BigInt(ADDRESS.toLowerCase()), ADDRESS)).toBe(true)
    expect(isSameAddress(BigInt(1), ADDRESS)).toBe(false)
    expect(isSameAddress(undefined, ADDRESS)).toBe(false)
  })
})
