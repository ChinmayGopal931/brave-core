// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// styles
import { Column, Text } from '$wallet/components/shared/style'
import { Wrapper } from './section.style'

interface Props {
  title?: string
  description?: string
}

/** A part of a page. */
export const Section = (props: React.PropsWithChildren<Props>) => {
  const { children, description, title } = props

  return (
    <Wrapper>
      {title && (
        <Column
          alignItems='flex-start'
          gap='4px'
        >
          <Text
            variant='large.semibold'
            textColor='primary'
            textAlign='left'
          >
            {title}
          </Text>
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
