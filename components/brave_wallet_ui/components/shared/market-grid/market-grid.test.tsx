// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'

// components
import { MarketGrid } from './market-grid'

// options
import { marketGridHeaders } from '../../../options/market-data-headers'

// mocks
import {
  coinMarketMockData, //
} from '../../../stories/mock-data/mock-coin-market-data'

const [coin] = coinMarketMockData

const renderMarketGrid = ({
  isBuySupported = false,
  isSwapSupported = false,
  isDepositSupported = false,
}) => {
  const callbacks = {
    onClickBuy: jest.fn(),
    onClickSwap: jest.fn(),
    onClickDeposit: jest.fn(),
    onSelectCoinMarket: jest.fn(),
    onUpdateIframeHeight: jest.fn(),
  }
  render(
    <MarketGrid
      headers={marketGridHeaders}
      coinMarketData={[coin]}
      showEmptyState={false}
      fiatCurrency='USD'
      isBuySupported={() => isBuySupported}
      isSwapSupported={() => isSwapSupported}
      isDepositSupported={() => isDepositSupported}
      {...callbacks}
    />,
  )
  return callbacks
}

describe('MarketGrid', () => {
  it.each([
    [{}, []],
    [{ isDepositSupported: true }, [S.BRAVE_WALLET_ACCOUNTS_DEPOSIT]],
    [
      { isSwapSupported: true, isDepositSupported: true },
      [S.BRAVE_WALLET_SWAP, S.BRAVE_WALLET_ACCOUNTS_DEPOSIT],
    ],
    [
      { isBuySupported: true, isSwapSupported: true },
      [
        S.BRAVE_WALLET_BUY,
        S.BRAVE_WALLET_SWAP,
        S.BRAVE_WALLET_ACCOUNTS_DEPOSIT,
      ],
    ],
  ])('shows the buttons of a coin: %j', (supported, buttons) => {
    renderMarketGrid(supported)
    expect(
      screen.queryAllByRole('button').map(({ textContent }) => textContent),
    ).toEqual(buttons)
  })

  it('opens the details with the row but not with its buttons', () => {
    const { onClickSwap, onClickDeposit, onSelectCoinMarket } =
      renderMarketGrid({ isSwapSupported: true, isDepositSupported: true })
    fireEvent.click(screen.getByText(S.BRAVE_WALLET_SWAP))
    expect(onClickSwap).toHaveBeenCalledWith(coin)
    fireEvent.click(screen.getByText(S.BRAVE_WALLET_ACCOUNTS_DEPOSIT))
    expect(onClickDeposit).toHaveBeenCalledWith(coin)
    expect(onSelectCoinMarket).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText(coin.name))
    expect(onSelectCoinMarket).toHaveBeenCalledWith(coin)
  })

  it('tells its height before the pictures of the coins have loaded', () => {
    const scrollHeight = jest
      .spyOn(Element.prototype, 'scrollHeight', 'get')
      .mockReturnValue(1040)
    expect(renderMarketGrid({}).onUpdateIframeHeight).toHaveBeenCalledWith(1040)
    scrollHeight.mockRestore()
  })
})
