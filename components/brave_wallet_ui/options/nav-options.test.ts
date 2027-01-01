// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { WalletRoutes } from '../constants/types'

// utils
import { loadTimeData } from '$web-common/loadTimeData'

const getRoutes = async (isEnabled: boolean, isIOS: boolean) => {
  jest
    .spyOn(loadTimeData, 'getBoolean')
    .mockImplementation((key) => (key === 'isIOS' ? isIOS : isEnabled))
  const { ExploreNavOptions, NavOptions } = await import('./nav-options')
  return [...NavOptions, ...ExploreNavOptions].map(({ route }) => route)
}

describe('nav options', () => {
  it('has no entries of features that are off', async () => {
    const routes = await getRoutes(false, false)
    expect(routes).toContain(WalletRoutes.Approvals)
    expect(routes).toContain(WalletRoutes.Privacy)
    expect(routes).not.toContain(WalletRoutes.PrivateBalance)
    expect(routes).not.toContain(WalletRoutes.Earn)
    expect(routes).not.toContain(WalletRoutes.Stocks)
  })

  it('has entries of features that are on', async () => {
    const routes = await getRoutes(true, false)
    expect(routes).toContain(WalletRoutes.PrivateBalance)
    expect(routes).toContain(WalletRoutes.Earn)
    expect(routes).toContain(WalletRoutes.Stocks)
  })

  it('has no Privacy page on iOS', async () => {
    expect(await getRoutes(false, true)).not.toContain(WalletRoutes.Privacy)
  })
})
