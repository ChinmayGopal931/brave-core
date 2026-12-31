// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import { List, ListIcon } from '../list/list.style'

interface Props {
  facts: Array<{
    icon: string
    title: string
    /** Every one starts a new line. */
    texts: React.ReactNode[]
  }>
}

export const FactList = ({ facts }: Props) => (
  <List>
    {facts.map(({ icon, texts, title }) => (
      <Row
        key={title}
        alignItems='flex-start'
        gap='16px'
        justifyContent='flex-start'
        padding='16px'
      >
        <ListIcon name={icon} />
        <Column alignItems='flex-start'>
          <Text
            variant='default.semibold'
            textColor='primary'
            textAlign='left'
          >
            {title}
          </Text>
          {texts.map((text, index) => (
            <Text
              key={index}
              variant='small.regular'
              textColor='tertiary'
              textAlign='left'
            >
              {text}
            </Text>
          ))}
        </Column>
      </Row>
    ))}
  </List>
)
