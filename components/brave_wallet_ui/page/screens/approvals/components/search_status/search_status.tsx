// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Alert from '@brave/nala/react/alert'

// queries
import { useGetNetworksQuery } from '$wallet/common/slices/api.slice'

// utils
import { formatLocale, getLocale } from '$web-common/locale'

// components
import { LoadingSkeleton } from '$wallet/components/shared/loading-skeleton'

// styles
import { Column, Text } from '$wallet/components/shared/style'
import { EmptyIcon } from '../../approvals.style'

interface Props {
  /** Undefined until a search was successful. */
  result: { count: number; incompleteChainIds: string[] } | undefined
  isError: boolean
  emptyText: string
  /** Whether some networks can't be searched at all. */
  hasUnsearchedNetworks?: boolean
}

/**
 * Tells how a search went. The green check means that nothing was found and
 * that no network is missing.
 */
export const SearchStatus = ({
  result,
  isError,
  emptyText,
  hasUnsearchedNetworks,
}: Props) => {
  // queries
  const { data: networks = [] } = useGetNetworksQuery()

  // render
  if (isError) {
    return (
      <Alert type='error'>
        {getLocale(S.BRAVE_WALLET_APPROVALS_LOAD_ERROR)}
      </Alert>
    )
  }

  if (!result) {
    return (
      <LoadingSkeleton
        count={3}
        height={72}
        inline
      />
    )
  }

  if (result.incompleteChainIds.length) {
    const networkNames = result.incompleteChainIds.map(
      (id) => networks.find(({ chainId }) => chainId === id)?.chainName ?? id,
    )
    return (
      <Alert type='warning'>
        {formatLocale(S.BRAVE_WALLET_APPROVALS_INCOMPLETE_WARNING, {
          $1: networkNames.join(', '),
        })}
      </Alert>
    )
  }

  return result.count ? null : (
    <Column
      gap='16px'
      padding='48px 16px'
    >
      {!hasUnsearchedNetworks && <EmptyIcon name='check-circle-outline' />}
      <Text
        variant='default.semibold'
        textColor='secondary'
      >
        {emptyText}
      </Text>
    </Column>
  )
}
