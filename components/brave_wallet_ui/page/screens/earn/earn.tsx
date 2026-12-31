// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useLocation } from 'react-router'

// options
import { EARN_OPTIONS } from '$wallet/options/earn_options'

// components
import { EarnDetails } from './components/earn_details/earn_details'
import { EarnOverview } from './components/earn_overview/earn_overview'

/** Lists the ways to earn with coins, or shows one of them. */
export const Earn = () => {
  // routing
  const { search } = useLocation()

  // computed
  const params = new URLSearchParams(search)
  const optionId = params.get('option')
  const option = EARN_OPTIONS.find(({ id }) => id === optionId)

  // render
  return option ? (
    <EarnDetails
      key={search}
      option={option}
      accountKey={params.get('account') ?? undefined}
    />
  ) : (
    <EarnOverview />
  )
}
