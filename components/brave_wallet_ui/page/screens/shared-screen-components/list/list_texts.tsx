// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// styles
import { Column, Text } from '$wallet/components/shared/style'

interface Props {
  title: string
  text: string
  isError?: boolean
}

/** Fills the space of a row between its icon and what stands at its end. */
export const ListTexts = ({ isError, text, title }: Props) => (
  <Column
    alignItems='flex-start'
    flex={1}
  >
    <Text
      variant='default.semibold'
      textColor='primary'
      textAlign='left'
    >
      {title}
    </Text>
    <Text
      variant='small.regular'
      textColor={isError ? 'error' : 'tertiary'}
      textAlign='left'
    >
      {text}
    </Text>
  </Column>
)
