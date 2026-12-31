// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'

// types
import type { EarnOption } from '$wallet/options/earn_options'

// hooks
import { useEarnRate, useEarnTokens } from '$wallet/common/hooks/use_earn'

// utils
import { getLocale } from '$web-common/locale'
import { formatRate } from '$wallet/utils/earn_utils'
import { makeEarnRoute } from '$wallet/utils/routes-utils'

// components
import {
  ExploreTokenIcon, //
} from '$wallet/page/screens/explore/components/explore_token_icon/explore_token_icon'
import {
  ListTexts, //
} from '$wallet/page/screens/shared-screen-components/list/list_texts'
import { NoRate } from '../no_rate/no_rate'

// styles
import { Text } from '$wallet/components/shared/style'
import {
  ExploreButton,
  RateColumn,
} from '$wallet/page/screens/explore/explore.style'
import {
  ListIcon, //
} from '$wallet/page/screens/shared-screen-components/list/list.style'

interface Props {
  option: EarnOption
  accountKey?: string
  title: string
  /** Parts without a text are left out. */
  description: Array<string | false | undefined>
}

/** Leads to the page of a way to earn. */
export const OptionRow = (props: Props) => {
  const { accountKey, description, option, title } = props

  // routing
  const history = useHistory()

  // hooks
  const token = useEarnTokens()[option.id]
  const { isLoading, rate } = useEarnRate(option)

  // render
  return (
    <ExploreButton
      onClick={() => history.push(makeEarnRoute(option.id, accountKey))}
    >
      <ExploreTokenIcon token={token} />
      <ListTexts
        title={title}
        text={description.filter(Boolean).join(' \u00b7 ')}
      />
      <RateColumn>
        <Text
          variant='default.semibold'
          textColor='primary'
        >
          {rate?.perYear !== undefined ? (
            formatRate(rate.perYear)
          ) : (
            <NoRate isLoading={isLoading} />
          )}
        </Text>
        <Text
          variant='small.regular'
          textColor='tertiary'
        >
          {getLocale(
            rate?.isOpen === false
              ? S.BRAVE_WALLET_EARN_CLOSED_NOW
              : S.BRAVE_WALLET_EARN_A_YEAR,
          )}
        </Text>
      </RateColumn>
      <ListIcon name='carat-right' />
    </ExploreButton>
  )
}
