// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import type { BraveWallet } from '$wallet/constants/types'

// hooks
import { useWalletSiteInfo } from './use_wallet_site_info'

const mockGetSiteInfo = jest.fn()

jest.mock('$wallet/constants/types', () => {
  const actual = jest.requireActual('$wallet/constants/types')
  return {
    ...actual,
    BraveWallet: {
      ...actual.BraveWallet,
      WalletSiteHandler: {
        getRemote: () => ({ getSiteInfo: mockGetSiteInfo }),
      },
    },
  }
})

const KNOWN_SITE = 'https://app.uniswap.org'
const OTHER_SITE = 'https://app.uniswep.org'

const knownSiteInfo: BraveWallet.WalletSiteInfo = {
  isPopular: true,
  similarHost: undefined,
  visitCount: 5,
  firstVisitTime: { msec: 0 },
}

describe('useWalletSiteInfo', () => {
  it('does not trust a website because of the previous one', async () => {
    mockGetSiteInfo.mockResolvedValueOnce({ siteInfo: knownSiteInfo })
    mockGetSiteInfo.mockReturnValueOnce(new Promise(() => {}))
    const { rerender, result } = await act(async () =>
      renderHook(useWalletSiteInfo, { initialProps: KNOWN_SITE }),
    )
    expect(mockGetSiteInfo).toHaveBeenCalledWith({ url: KNOWN_SITE })
    expect(result.current).toBe(knownSiteInfo)
    rerender(OTHER_SITE)
    expect(mockGetSiteInfo).toHaveBeenCalledWith({ url: OTHER_SITE })
    expect(result.current).toBeUndefined()
  })

  it('ignores a late answer about the previous website', async () => {
    let answerLate = () => {}
    mockGetSiteInfo.mockReturnValueOnce(
      new Promise((resolve) => {
        answerLate = () => resolve({ siteInfo: knownSiteInfo })
      }),
    )
    mockGetSiteInfo.mockReturnValueOnce(new Promise(() => {}))
    const { rerender, result } = renderHook(useWalletSiteInfo, {
      initialProps: KNOWN_SITE,
    })
    rerender(OTHER_SITE)
    await act(async () => answerLate())
    expect(result.current).toBeUndefined()
  })
})
