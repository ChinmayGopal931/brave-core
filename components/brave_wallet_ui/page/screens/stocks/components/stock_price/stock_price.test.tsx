// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render } from '@testing-library/react'

// utils
import { WalletTestThemeProvider } from '$wallet/utils/test-utils'

// components
import { StockPrice } from './stock_price'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const renderPrice = (percentageChange24h?: string) =>
  render(
    <StockPrice
      fiatCurrency='USD'
      price={
        percentageChange24h === undefined
          ? undefined
          : {
              coin: 60,
              chainId: '0x1',
              address: '',
              price: '412.5',
              percentageChange24h,
              vsCurrency: 'USD',
              cacheStatus: 0,
              source: 0,
            }
      }
    />,
    { wrapper: WalletTestThemeProvider },
  ).container

describe('StockPrice', () => {
  it.each([
    ['1.234', '+1.23%'],
    ['-2', '\u22122.00%'],
  ])('shows a change of %s', (change, text) => {
    expect(renderPrice(change)).toHaveTextContent(
      `$412.50${S.BRAVE_WALLET_STOCKS_CHANGE_24H} ${text}`,
    )
  })

  it("only shows what's known", () => {
    expect(renderPrice('')).toHaveTextContent(/^\$412\.50$/)
    expect(renderPrice()).toHaveTextContent(/^\u2013$/)
  })
})
