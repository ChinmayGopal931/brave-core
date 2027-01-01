// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// hooks
import { useRichestAccount } from '../../hooks/use_richest_account'
import { useStockPrices } from '../../hooks/use_stock_prices'

// utils
import { getLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'
import { makeSwapOrBridgeRoute } from '$wallet/utils/routes-utils'
import type { Stock } from '$wallet/utils/stock_utils'

// components
import {
  PageTitleHeader, //
} from '$wallet/page/components/card_headers/page_title_header'
import {
  WalletPageWrapper, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper'
import {
  ExploreTokenIcon, //
} from '$wallet/page/screens/explore/components/explore_token_icon/explore_token_icon'
import {
  ListTexts, //
} from '$wallet/page/screens/shared-screen-components/list/list_texts'
import { StockPrice } from '../stock_price/stock_price'

// styles
import { Text } from '$wallet/components/shared/style'
import {
  BalanceCard, //
} from '$wallet/page/screens/shared-screen-components/balance_card/balance_card.style'
import {
  InlineButton, //
} from '$wallet/page/screens/shared-screen-components/form/form.style'
import {
  List,
  ListRow,
} from '$wallet/page/screens/shared-screen-components/list/list.style'

interface Props {
  stock: Stock
  usdc?: BraveWallet.BlockchainToken
}

/** Shows the tokens of a share, and lets the user buy them. */
export const StockDetails = ({ stock, usdc }: Props) => {
  // routing
  const history = useHistory()

  // hooks
  const stocks = React.useMemo(() => [stock], [stock])
  const { fiatCurrency, getPrice, getStockPrice } = useStockPrices(stocks)
  const buyer = useRichestAccount(usdc)

  // render
  return (
    <WalletPageWrapper
      wrapContentInBox
      useCardInPanel
      cardHeader={
        <PageTitleHeader
          title={stock.name}
          showBackButton
          onBack={() => history.push(WalletRoutes.Stocks)}
        />
      }
    >
      <BalanceCard>
        <Text
          variant='default.semibold'
          textColor='secondary'
        >
          {stock.ticker}
        </Text>
        <Text
          variant='heading.h1'
          textColor='primary'
        >
          {new Amount(getStockPrice(stock)?.price ?? '').formatAsFiat(
            fiatCurrency,
          ) || '\u2013'}
        </Text>
      </BalanceCard>

      <List>
        {stock.tokens.map(({ issuer, token }) => (
          <ListRow key={issuer.name}>
            <ExploreTokenIcon token={token} />
            <ListTexts
              title={token.symbol}
              text={issuer.product}
            />
            <StockPrice
              fiatCurrency={fiatCurrency}
              price={getPrice(token)}
            />
            <InlineButton
              size='small'
              isDisabled={!usdc}
              onClick={() =>
                usdc
                && history.push(
                  makeSwapOrBridgeRoute({
                    fromToken: usdc,
                    fromAccount: buyer,
                    toToken: token,
                  }),
                )
              }
            >
              {getLocale(S.BRAVE_WALLET_BUY)}
            </InlineButton>
          </ListRow>
        ))}
      </List>
    </WalletPageWrapper>
  )
}
