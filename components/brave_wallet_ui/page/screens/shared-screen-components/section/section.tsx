// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// components
import {
  InfoIconTooltip, //
} from '$wallet/components/shared/info_icon_tooltip/info_icon_tooltip'

// styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import { Wrapper } from './section.style'

interface Props {
  title?: string
  description?: string
  /** Explains more in a tooltip next to the title. */
  info?: string
}

/** A part of a page. */
export const Section = (props: React.PropsWithChildren<Props>) => {
  const { children, description, info, title } = props

  return (
    <Wrapper>
      {title && (
        <Column
          alignItems='flex-start'
          gap='4px'
        >
          <Row
            gap='4px'
            justifyContent='flex-start'
          >
            <Text
              variant='large.semibold'
              textColor='primary'
              textAlign='left'
            >
              {title}
            </Text>
            {info && <InfoIconTooltip text={info} />}
          </Row>
          {description && (
            <Text
              variant='small.regular'
              textColor='secondary'
              textAlign='left'
            >
              {description}
            </Text>
          )}
        </Column>
      )}
      {children}
    </Wrapper>
  )
}
