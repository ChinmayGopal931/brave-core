// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// utils
import { numberArrayToHexStr } from './hex-utils'

// Encodes calls of contracts on Ethereum whose arguments are all 32 bytes long.

const SELECTOR_LENGTH = 8
const WORD_LENGTH = 64

const encodeWord = (value: string | bigint) =>
  BigInt(value).toString(16).padStart(WORD_LENGTH, '0')

/** The selector is the start of the hash that names a function. */
export const encodeCall = (selector: string, ...args: Array<string | bigint>) =>
  `0x${selector}${args.map(encodeWord).join('')}`

export const encodeWords = (...values: Array<string | bigint>) =>
  `0x${values.map(encodeWord).join('')}`

export const decodeWords = (hex: string): bigint[] =>
  (hex.replace(/^0x/, '').match(/.{64}/g) ?? []).map((word) =>
    BigInt(`0x${word}`),
  )

export const decodeCall = (data: number[]) => {
  const hex = numberArrayToHexStr(data)
  return {
    selector: hex.slice(0, SELECTOR_LENGTH),
    args: decodeWords(hex.slice(SELECTOR_LENGTH)),
  }
}

export const isSameAddress = (word: bigint | undefined, address: string) =>
  word === BigInt(address)
