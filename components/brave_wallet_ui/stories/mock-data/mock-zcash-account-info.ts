// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'

const makeAddress = (addressString: string, change: number) => ({
  addressString,
  keyId: { account: 0, change, index: 0 },
})

export const mockShieldedZCashAccountInfo: BraveWallet.ZCashAccountInfo = {
  nextTransparentReceiveAddress: makeAddress('t1-receive', 0),
  nextTransparentChangeAddress: makeAddress('t1-change', 1),
  unifiedAddress: 'u1-unified',
  orchardAddress: 'u1-shielded',
  orchardInternalAddress: 'u1-internal',
  accountShieldBirthday: { value: BigInt(100), hash: 'hash' },
}
