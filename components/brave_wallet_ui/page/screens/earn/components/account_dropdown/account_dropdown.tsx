// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import type { EarnBalance } from '$wallet/utils/earn_balance_utils'

// queries
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'

// utils
import { findAccountByUniqueKey } from '$wallet/utils/account-utils'

// components
import {
  FieldLabel, //
} from '$wallet/page/screens/shared-screen-components/form/field_label'

// styles
import { Dropdown } from '$wallet/page/screens/shared-screen-components/form/form.style'

interface Props {
  label: string
  balances: EarnBalance[]
  selected?: EarnBalance
  getText: (balance: EarnBalance) => string
  onChange: (accountKey?: string) => void
}

export const AccountDropdown = (props: Props) => {
  const { balances, getText, label, onChange, selected } = props

  // queries
  const { accounts } = useAccountsQuery()

  // computed
  const getName = ({ accountId }: EarnBalance) =>
    findAccountByUniqueKey(accounts, accountId.uniqueKey)?.name ?? ''

  // render
  return (
    <Dropdown
      value={selected?.accountId.uniqueKey}
      onChange={({ value }) => onChange(value)}
    >
      <div slot='label'>
        <FieldLabel>{label}</FieldLabel>
      </div>
      <div slot='value'>
        {selected && `${getName(selected)} \u00b7 ${getText(selected)}`}
      </div>
      {balances.map((balance) => (
        <leo-option
          key={balance.accountId.uniqueKey}
          value={balance.accountId.uniqueKey}
        >
          {getName(balance)} ({getText(balance)})
        </leo-option>
      ))}
    </Dropdown>
  )
}
