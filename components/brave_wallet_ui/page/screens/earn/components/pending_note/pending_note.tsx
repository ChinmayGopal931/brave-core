// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// utils
import { getLocale } from '$web-common/locale'

// styles
import { Row, Text } from '$wallet/components/shared/style'
import { SmallProgressRing } from '../../earn.style'

/** Tells that the network still has to confirm a change. */
export const PendingNote = () => (
  <Row
    gap='8px'
    justifyContent='flex-start'
  >
    <SmallProgressRing />
    <Text
      variant='small.regular'
      textColor='secondary'
    >
      {getLocale(S.BRAVE_WALLET_EARN_PENDING)}
    </Text>
  </Row>
)
