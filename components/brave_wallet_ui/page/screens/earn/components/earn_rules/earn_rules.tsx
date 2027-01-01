// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// utils
import { getLocale } from '$web-common/locale'

// styles
import { Text } from '$wallet/components/shared/style'
import { Collapse, Rules } from './earn_rules.style'

const RULES = [
  S.BRAVE_WALLET_EARN_RULE_AGE,
  S.BRAVE_WALLET_EARN_RULE_SIZE,
  S.BRAVE_WALLET_EARN_RULE_EXIT,
  S.BRAVE_WALLET_EARN_RULE_CODE_CHANGES,
  S.BRAVE_WALLET_EARN_RULE_BLOCKING,
]

/** Explains why some places are on the page and others aren't. */
export const EarnRules = () => {
  // state
  const [isOpen, setIsOpen] = React.useState(false)

  // render
  return (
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
  )
}
