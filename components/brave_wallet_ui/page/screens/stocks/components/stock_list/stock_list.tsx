// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'
import Button from '@brave/nala/react/button'
import Icon from '@brave/nala/react/icon'

// hooks
import { useStockPrices } from '../../hooks/use_stock_prices'

// utils
import { getLocale } from '$web-common/locale'
import { makeStockRoute } from '$wallet/utils/routes-utils'
import { searchStocks, Stock } from '$wallet/utils/stock_utils'

// components
import {
  ExploreTokenIcon, //
} from '$wallet/page/screens/explore/components/explore_token_icon/explore_token_icon'
import {
  ListTexts, //
} from '$wallet/page/screens/shared-screen-components/list/list_texts'
import { StockPrice } from '../stock_price/stock_price'

// styles
import { Row, Text } from '$wallet/components/shared/style'
import { ExploreButton } from '$wallet/page/screens/explore/explore.style'
import {
  Form,
  Input,
} from '$wallet/page/screens/shared-screen-components/form/form.style'
import {
  List,
  ListIcon,
} from '$wallet/page/screens/shared-screen-components/list/list.style'

const STOCKS_PER_PAGE = 15

interface Props {
  stocks: Stock[]
}

/** Lets the user search the shares that the wallet knows. */
export const StockList = ({ stocks }: Props) => {
  // routing
  const history = useHistory()

  // state
  const [searchText, setSearchText] = React.useState('')
  const [count, setCount] = React.useState(STOCKS_PER_PAGE)

  // memos
  const foundStocks = React.useMemo(
    () => searchStocks(stocks, searchText),
    [stocks, searchText],
  )
  const visibleStocks = React.useMemo(
    () => foundStocks.slice(0, count),
    [foundStocks, count],
  )

  // hooks
  const { fiatCurrency, getStockPrice } = useStockPrices(visibleStocks)

  // render
  return (
    <>
      <Row justifyContent='flex-start'>
        <Text
          variant='default.regular'
          textColor='secondary'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_STOCKS_DESCRIPTION)}
        </Text>
      </Row>
      <Form>
        <Input
          type='text'
          placeholder={getLocale(S.BRAVE_WALLET_STOCKS_SEARCH)}
          value={searchText}
          onInput={({ value }) => {
            setSearchText(value)
            setCount(STOCKS_PER_PAGE)
          }}
        >
          <Icon
            name='search'
            slot='left-icon'
          />
        </Input>
        {visibleStocks.length > 0 ? (
          <List>
            {visibleStocks.map((stock) => (
              <ExploreButton
                key={stock.ticker}
                onClick={() => history.push(makeStockRoute(stock.ticker))}
              >
                <ExploreTokenIcon token={stock.tokens[0].token} />
                <ListTexts
                  title={stock.name}
                  text={stock.ticker}
                />
                <StockPrice
                  fiatCurrency={fiatCurrency}
                  price={getStockPrice(stock)}
                />
                <ListIcon name='carat-right' />
              </ExploreButton>
            ))}
          </List>
        ) : (
          <Text
            variant='default.regular'
            textColor='tertiary'
          >
            {getLocale(S.BRAVE_WALLET_CONNECT_HARDWARE_SEARCH_NOTHING_FOUND)}
          </Text>
        )}
        {foundStocks.length > count && (
          <Button
            kind='plain-faint'
            onClick={() => setCount(count + STOCKS_PER_PAGE)}
          >
            {getLocale(S.BRAVE_WALLET_LOAD_MORE_ACCOUNTS_HARDWARE_WALLET)}
          </Button>
        )}
      </Form>
    </>
  )
}
