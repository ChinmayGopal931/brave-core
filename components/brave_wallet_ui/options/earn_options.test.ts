// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { isValidChecksumAddress } from 'ethereumjs-util'

// options
import { EARN_OPTIONS } from './earn_options'

describe('EARN_OPTIONS', () => {
  it.each(
    EARN_OPTIONS.flatMap(({ assetAddress, contractAddress, id, receipt }) =>
      [assetAddress, contractAddress, receipt?.address]
        .filter((address) => !!address)
        .map((address) => [id, address]),
    ),
  )('has no typo in an address for %s: %s', (_, address) => {
    expect(isValidChecksumAddress(address ?? '')).toBe(true)
  })

  it.each(EARN_OPTIONS.filter(({ receipt }) => !!receipt))(
    'counts $receipt.symbol like $symbol',
    ({ decimals, receipt }) => {
      expect(receipt?.decimals).toBe(decimals)
    },
  )
})
