// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// utils
import { getLocale } from '$web-common/locale'

// components
import {
  FactList, //
} from '$wallet/page/screens/shared-screen-components/fact_list/fact_list'
import { Section } from '$wallet/page/screens/shared-screen-components/section/section'

const STEPS = [
  {
    icon: 'eye-on',
    title: S.BRAVE_WALLET_PRIVATE_BALANCE_WHEN_SHIELDING_TITLE,
    description: S.BRAVE_WALLET_PRIVATE_BALANCE_WHEN_SHIELDING_DESCRIPTION,
  },
  {
    icon: 'eye-off',
    title: S.BRAVE_WALLET_PRIVATE_BALANCE_WHEN_SENDING_TITLE,
    description: S.BRAVE_WALLET_PRIVATE_BALANCE_WHEN_SENDING_DESCRIPTION,
  },
]

/** Tells what the blockchain shows about the private balance. */
export const VisibilityInfo = () => (
  <Section title={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_VISIBILITY_TITLE)}>
    <FactList
      facts={STEPS.map(({ description, icon, title }) => ({
        icon,
        title: getLocale(title),
        texts: [getLocale(description)],
      }))}
    />
  </Section>
)
