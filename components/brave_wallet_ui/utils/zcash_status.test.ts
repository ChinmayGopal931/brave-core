// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// you can obtain one at https://mozilla.org/MPL/2.0/.

import { BraveWallet } from '../constants/types'
import {
  mockEthSendTransaction,
  mockZecSendTransaction,
} from '../stories/mock-data/mock-transaction-info'
import { getZCashLookupMessage } from './tx-utils'

describe('Zcash status checks', () => {
  const { kUnknown, kPrivateDelayed, kPrivate, kById } =
    BraveWallet.ZCashStatusLookup
  const { Submitted, Confirmed } = BraveWallet.TransactionStatus
  const message = (
    statusLookup: BraveWallet.ZCashStatusLookup,
    txStatus = Submitted,
  ) =>
    getZCashLookupMessage({
      txDataUnion: {
        zecTxData: {
          ...mockZecSendTransaction.txDataUnion.zecTxData!,
          statusLookup,
        },
      },
      txStatus,
    })

  it('only describes the last known check while waiting', () => {
    expect(message(kUnknown)).toBeUndefined()
    expect(message(kPrivateDelayed)).toEqual(
      S.BRAVE_WALLET_ZCASH_LOOKUP_DELAYED,
    )
    expect(message(kPrivate)).toEqual(S.BRAVE_WALLET_ZCASH_LOOKUP_PRIVATE)
    expect(message(kPrivateDelayed, Confirmed)).toBeUndefined()
    expect(getZCashLookupMessage(mockEthSendTransaction)).toBeUndefined()
  })

  it('keeps the transaction ID disclosure after confirmation', () => {
    expect(message(kById)).toEqual(S.BRAVE_WALLET_ZCASH_LOOKUP_BY_ID)
    expect(message(kById, Confirmed)).toEqual(S.BRAVE_WALLET_ZCASH_LOOKUP_BY_ID)
  })
})
