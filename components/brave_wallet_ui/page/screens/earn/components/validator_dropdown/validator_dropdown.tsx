// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import type { SolanaValidator } from '$wallet/utils/earn_rate_utils'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { getAddressLabel } from '$wallet/utils/account-utils'
import { formatRate } from '$wallet/utils/earn_utils'

// components
import {
  FieldLabel, //
} from '$wallet/page/screens/shared-screen-components/form/field_label'

// styles
import { Text } from '$wallet/components/shared/style'
import { Dropdown } from '$wallet/page/screens/shared-screen-components/form/form.style'

interface Props {
  validators: SolanaValidator[]
  selected?: SolanaValidator
  /** How many validators these were picked from. */
  count: number
  onChange: (address?: string) => void
}

export const ValidatorDropdown = (props: Props) => {
  const { count, onChange, selected, validators } = props

  return (
    <>
      <Dropdown
        value={selected?.address}
        onChange={({ value }) => onChange(value)}
      >
        <div slot='label'>
          <FieldLabel>{getLocale(S.BRAVE_WALLET_EARN_VALIDATOR)}</FieldLabel>
        </div>
        <div slot='value'>
          {selected
            && `${getAddressLabel(selected.address)} \u00b7 ${formatRate(selected.rate)}`}
        </div>
        {validators.map(({ address, commission, rate }) => (
          <leo-option
            key={address}
            value={address}
          >
            {formatLocale(S.BRAVE_WALLET_EARN_VALIDATOR_OPTION, {
              $1: getAddressLabel(address),
              $2: formatRate(rate),
              $3: `${commission}%`,
            })}
          </leo-option>
        ))}
      </Dropdown>
      <Text
        variant='small.regular'
        textColor='tertiary'
        textAlign='left'
      >
        {formatLocale(S.BRAVE_WALLET_EARN_VALIDATOR_DESCRIPTION, {
          $1: count.toLocaleString(),
        })}
      </Text>
    </>
  )
}
