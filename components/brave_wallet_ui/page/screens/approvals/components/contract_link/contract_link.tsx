// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Icon from '@brave/nala/react/icon'
import Label from '@brave/nala/react/label'

// types
import { BraveWallet } from '$wallet/constants/types'

// queries
import { useGetNetworkQuery } from '$wallet/common/slices/api.slice'

// hooks
import { useExplorer } from '$wallet/common/hooks/explorer'
import { useContractWarning } from '$wallet/common/hooks/use_contract_warning'

// utils
import { getAddressLabel } from '$wallet/utils/account-utils'
import { getLocale } from '$web-common/locale'

// styles
import { Row } from '$wallet/components/shared/style'
import { AddressButton } from '../../approvals.style'

/** Links to a contract in the block explorer, and labels an unusual one. */
export const ContractLink = ({
  address,
  chainId,
  coin,
}: {
  address: string
  chainId: string
  coin: BraveWallet.CoinType
}) => {
  // hooks
  const { data: network } = useGetNetworkQuery({ chainId, coin })
  const openExplorer = useExplorer(network)
  const warning = useContractWarning({ address, chainId, coin })

  // render
  return (
    <Row
      flexWrap='wrap'
      gap='8px'
      justifyContent='flex-start'
      width='unset'
    >
      <AddressButton
        title={address}
        onClick={openExplorer('address', address)}
      >
        {getAddressLabel(address)}
        <Icon name='arrow-diagonal-up-right' />
      </AddressButton>
      {warning && (
        <Label
          color={warning.isSevere ? 'red' : 'yellow'}
          mode='default'
        >
          {getLocale(warning.title)}
        </Label>
      )}
    </Row>
  )
}
