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

// styles
import { Text } from '$wallet/components/shared/style'
import { Collapse, Rules } from './earn_rules.style'

const NOT_LISTED = [
  { title: 'Bitcoin', text: S.BRAVE_WALLET_EARN_BITCOIN_NOT_LISTED },
  { title: 'Zcash', text: S.BRAVE_WALLET_EARN_ZCASH_NOT_LISTED },
  {
    title: 'Cardano, Polkadot',
    text: S.BRAVE_WALLET_EARN_CARDANO_AND_POLKADOT_NOT_LISTED,
  },
]

const RULES = [
  S.BRAVE_WALLET_EARN_RULE_AGE,
  S.BRAVE_WALLET_EARN_RULE_SIZE,
  S.BRAVE_WALLET_EARN_RULE_EXIT,
  S.BRAVE_WALLET_EARN_RULE_CODE_CHANGES,
  S.BRAVE_WALLET_EARN_RULE_BLOCKING,
]

/** Explains why some places and coins are on the page and others aren't. */
export const EarnRules = () => {
  // state
  const [isOpen, setIsOpen] = React.useState(false)

  // render
  return (
    <>
      <Section title={getLocale(S.BRAVE_WALLET_EARN_NOT_LISTED_TITLE)}>
        <FactList
          facts={NOT_LISTED.map(({ text, title }) => ({
            icon: 'info-outline',
            title,
            texts: [getLocale(text)],
          }))}
        />
      </Section>
      <Collapse
        title={getLocale(S.BRAVE_WALLET_EARN_RULES_TITLE)}
        isOpen={isOpen}
        onToggle={({ open }) => setIsOpen(open)}
      >
        <Rules>
          {RULES.map((rule) => (
            <li key={rule}>{getLocale(rule)}</li>
          ))}
        </Rules>
        <Text
          variant='default.regular'
          textColor='secondary'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_EARN_RULES_NOTE)}
        </Text>
      </Collapse>
    </>
  )
}
