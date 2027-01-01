// Copyright (c) 2023 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { loadTimeData } from '$web-common/loadTimeData'
import { AccountPageTabs, BraveWallet, WalletRoutes } from '../constants/types'
import { makeNetworkAsset } from '../options/asset-options'
import {
  mockBitcoinAccount,
  mockEthAccount,
} from '../stories/mock-data/mock-wallet-accounts'
import {
  mockEthToken,
  mockZecToken,
} from '../stories/mock-data/mock-asset-options'
import { mockEthMainnet } from '../stories/mock-data/mock-networks'
import {
  expandWalletRoute,
  isPersistableSessionRoute,
  makeAccountRoute,
  makeAccountTransactionRoute,
  makeEarnRoute,
  makePortfolioNftCollectionRoute,
  makeSendRoute,
  makeStockRoute,
  makeSwapOrBridgeRoute,
} from './routes-utils'

describe('makeAccountRoute', () => {
  it('routes for eth account', () => {
    expect(
      makeAccountRoute(mockEthAccount, AccountPageTabs.AccountAssetsSub),
    ).toBe('/crypto/accounts/0x7d66c9ddAED3115d93Bd1790332f3Cd06Cf52B14/assets')
    expect(
      makeAccountRoute(mockEthAccount, AccountPageTabs.AccountNFTsSub),
    ).toBe('/crypto/accounts/0x7d66c9ddAED3115d93Bd1790332f3Cd06Cf52B14/nfts')
    expect(
      makeAccountRoute(mockEthAccount, AccountPageTabs.AccountTransactionsSub),
    ).toBe(
      '/crypto/accounts/0x7d66c9ddAED3115d93Bd1790332f3Cd06Cf52B14/transactions',
    )
  })

  it('routes for bitcoin account', () => {
    expect(
      makeAccountRoute(mockBitcoinAccount, AccountPageTabs.AccountAssetsSub),
    ).toBe('/crypto/accounts/mockBitcoinAccount_uniqueKey/assets')
    expect(
      makeAccountRoute(mockBitcoinAccount, AccountPageTabs.AccountNFTsSub),
    ).toBe('/crypto/accounts/mockBitcoinAccount_uniqueKey/nfts')
    expect(
      makeAccountRoute(
        mockBitcoinAccount,
        AccountPageTabs.AccountTransactionsSub,
      ),
    ).toBe('/crypto/accounts/mockBitcoinAccount_uniqueKey/transactions')
  })
})

describe('makeAccountTransactionRoute', () => {
  it('transaction for eth account', () => {
    expect(makeAccountTransactionRoute(mockEthAccount, '#transactionId')).toBe(
      '/crypto/accounts/0x7d66c9ddAED3115d93Bd1790332f3Cd06Cf52B14/'
        + 'transactions#transactionId',
    )
  })

  it('transaction for bitcoin account', () => {
    expect(
      makeAccountTransactionRoute(mockBitcoinAccount, '#transactionId'),
    ).toBe(
      '/crypto/accounts/mockBitcoinAccount_uniqueKey/transactions#transactionId',
    )
  })
})

describe('makePortfolioNftCollectionRoute', () => {
  it('uses the correct router params', () => {
    expect(WalletRoutes.PortfolioNFTCollection).toBe(
      '/crypto/portfolio/collections/:collectionName',
    )

    const routeWithoutPage = makePortfolioNftCollectionRoute('MoonCatsRescue')
    expect(routeWithoutPage).toBe(
      '/crypto/portfolio/collections/MoonCatsRescue',
    )

    const routeWithPage = makePortfolioNftCollectionRoute('MoonCatsRescue', 2)
    expect(routeWithPage).toBe(
      '/crypto/portfolio/collections/MoonCatsRescue?page=2',
    )
  })
})

describe('isPersistableSessionRoute', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('persists Connections only when opened from a popup panel', () => {
    expect(
      isPersistableSessionRoute(WalletRoutes.Connections, true, false),
    ).toBe(true)
    expect(
      isPersistableSessionRoute(WalletRoutes.Connections, true, true),
    ).toBe(false)
    expect(
      isPersistableSessionRoute(WalletRoutes.Connections, false, false),
    ).toBe(false)
  })

  it('persists send, swap and bridge everywhere', () => {
    for (const route of [
      WalletRoutes.Send,
      WalletRoutes.Swap,
      WalletRoutes.Bridge,
    ]) {
      expect(isPersistableSessionRoute(route, true, false)).toBe(true)
      expect(isPersistableSessionRoute(route, true, true)).toBe(true)
      expect(isPersistableSessionRoute(route, false, false)).toBe(true)
    }
  })

  it('persists the pages of features that are on', () => {
    jest
      .spyOn(loadTimeData, 'getBoolean')
      .mockImplementation((key) => key !== 'isIOS')
    for (const route of [
      makeEarnRoute('usdc'),
      makeStockRoute('NVDA'),
      WalletRoutes.PrivateBalance,
      WalletRoutes.Approvals,
      WalletRoutes.Privacy,
    ]) {
      expect(isPersistableSessionRoute(route, true, false)).toBe(true)
      expect(isPersistableSessionRoute(route, false, false)).toBe(true)
    }
  })

  it('persists no pages of features that are off', () => {
    jest.spyOn(loadTimeData, 'getBoolean').mockReturnValue(false)
    for (const route of [
      WalletRoutes.Earn,
      WalletRoutes.Stocks,
      WalletRoutes.PrivateBalance,
    ]) {
      expect(isPersistableSessionRoute(route)).toBe(false)
    }
  })

  it('persists the card hub for the panel and side panel only', () => {
    expect(isPersistableSessionRoute(WalletRoutes.Cards, true, false)).toBe(
      true,
    )
    expect(isPersistableSessionRoute(WalletRoutes.Cards, true, true)).toBe(true)
    expect(isPersistableSessionRoute(WalletRoutes.Cards, false, false)).toBe(
      false,
    )
    expect(isPersistableSessionRoute(WalletRoutes.Accounts, true, false)).toBe(
      true,
    )
  })
})

describe('makeSendRoute', () => {
  it('should return a route with chainId and token params', () => {
    expect(makeSendRoute(mockEthToken)).toBe(
      '/crypto/send?chainId=0x1&token=ETH#token',
    )
  })

  it('should return a route with chainId, token and account params', () => {
    expect(makeSendRoute(mockEthToken, mockEthAccount)).toBe(
      '/crypto/send?chainId=0x1&token=ETH&account=mockEthAccount_uniqueKey#token',
    )
  })

  it(
    'should return a route with chainId, token, '
      + 'account and recipient params',
    () => {
      expect(makeSendRoute(mockEthToken, mockEthAccount, '0x1234567890')).toBe(
        '/crypto/send?chainId=0x1&token=ETH&account=mockEthAccount_uniqueKey'
          + '&recipient=0x1234567890#token',
      )
    },
  )

  it('should return a route with chainId, token and recipient params', () => {
    expect(makeSendRoute(mockEthToken, undefined, '0x1234567890')).toBe(
      '/crypto/send?chainId=0x1&token=ETH&recipient=0x1234567890#token',
    )
  })
})

describe('makeSwapOrBridgeRoute', () => {
  it('tells which kind of ZEC the user pays with', () => {
    expect(
      makeSwapOrBridgeRoute({
        fromToken: {
          ...mockZecToken,
          zcashTokenType: BraveWallet.ZCashTokenType.kOrchard,
        },
      }),
    ).toBe(
      '/crypto/swap?fromChainId=zcash_mainnet&fromToken=ZEC'
        + '&toChainId=zcash_mainnet&fromZcashTokenType=2',
    )
    expect(
      makeSwapOrBridgeRoute({ fromToken: makeNetworkAsset(mockEthMainnet) }),
    ).toBe('/crypto/swap?fromChainId=0x1&fromToken=ETH&toChainId=0x1')
  })
})

describe('makeEarnRoute', () => {
  it('leads to the page of an option', () => {
    expect(makeEarnRoute('usdc')).toBe('/crypto/explore/earn?option=usdc')
  })
})

describe('makeStockRoute', () => {
  it('leads to the page of a share', () => {
    expect(makeStockRoute('B&C')).toBe('/crypto/explore/stocks?stock=B%26C')
  })
})

describe('expandWalletRoute', () => {
  const createTab = jest.fn()

  beforeEach(() => {
    Object.assign(chrome, { tabs: { create: createTab } })
  })

  it('opens the same page in a tab', () => {
    expandWalletRoute(WalletRoutes.Swap, {
      pathname: WalletRoutes.Swap,
      search: '?fromChainId=0x1',
    })
    expect(createTab).toHaveBeenCalledWith(
      { url: 'chrome://wallet/crypto/swap?fromChainId=0x1' },
      expect.any(Function),
    )
  })

  it("doesn't take the query to another page", () => {
    expandWalletRoute(WalletRoutes.Portfolio, {
      pathname: WalletRoutes.PortfolioAssets,
      search: '?fromChainId=0x1',
    })
    expect(createTab).toHaveBeenCalledWith(
      { url: 'chrome://wallet/crypto/portfolio' },
      expect.any(Function),
    )
  })
})
