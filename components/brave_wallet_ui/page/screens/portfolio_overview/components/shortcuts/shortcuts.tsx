// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'

// types
import { WalletRoutes } from '$wallet/constants/types'

// constants
import {
  LOCAL_STORAGE_KEYS, //
} from '$wallet/common/constants/local-storage-keys'

// hooks
import { useShieldedBalance } from '$wallet/common/hooks/use_shielded_balance'

// utils
import { getLocale } from '$web-common/locale'
import {
  isEarnEnabled,
  isPrivateBalanceEnabled,
} from '$wallet/utils/feature_utils'
import { formatUsdc } from '$wallet/utils/shield_utils'

// styles
import { Text } from '$wallet/components/shared/style'
import { Shortcut, ShortcutIcon, Wrapper } from './shortcuts.style'

const PrivateBalanceText = () => {
  const { balance, isUnavailable } = useShieldedBalance(false)
  return (
    <>
      {balance?.totals
        ? formatUsdc(balance.totals.ready)
        : getLocale(
            isUnavailable || balance
              ? S.BRAVE_WALLET_SHORTCUT_PRIVATE_BALANCE_DESCRIPTION
              : S.BRAVE_WALLET_SHORTCUT_LOADING,
          )}
    </>
  )
}

/** Leads to pages that have no place in the bottom bar of the panel. */
export const Shortcuts = () => {
  // routing
  const history = useHistory()

  // computed
  // Finding the private balance takes a while, so only do it for its users.
  const hasPrivateBalance = !!window.localStorage.getItem(
    LOCAL_STORAGE_KEYS.HAS_PRIVATE_BALANCE,
  )
  const shortcuts = [
    {
      icon: 'shield-done',
      title: getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_CARD_TITLE),
      text: hasPrivateBalance ? (
        <PrivateBalanceText />
      ) : (
        getLocale(S.BRAVE_WALLET_SHORTCUT_PRIVATE_BALANCE_DESCRIPTION)
      ),
      route: WalletRoutes.PrivateBalance,
      isEnabled: isPrivateBalanceEnabled(),
    },
    {
      icon: 'hand-coins',
      title: getLocale(S.BRAVE_WALLET_TOP_NAV_EARN),
      text: getLocale(S.BRAVE_WALLET_SHORTCUT_EARN_DESCRIPTION),
      route: WalletRoutes.Earn,
      isEnabled: isEarnEnabled(),
    },
    {
      icon: 'contract',
      title: getLocale(S.BRAVE_WALLET_TOP_NAV_APPROVALS),
      text: getLocale(S.BRAVE_WALLET_SHORTCUT_APPROVALS_DESCRIPTION),
      route: WalletRoutes.Approvals,
      isEnabled: true,
    },
  ].filter(({ isEnabled }) => isEnabled)

  // render
  return (
    <Wrapper>
      {shortcuts.map(({ icon, route, text, title }) => (
        <Shortcut
          key={route}
          onClick={() => history.push(route)}
        >
          <ShortcutIcon name={icon} />
          <Text
            variant='small.semibold'
            textColor='primary'
            textAlign='left'
          >
            {title}
          </Text>
          <Text
            variant='small.regular'
            textColor='tertiary'
            textAlign='left'
          >
            {text}
          </Text>
        </Shortcut>
      ))}
    </Wrapper>
  )
}
