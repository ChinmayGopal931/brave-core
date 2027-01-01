// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// queries
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'
import { useGetNetworksQuery } from '$wallet/common/slices/api.slice'

// hooks
import {
  getWalletIpAddress,
  useWalletServerLogs,
} from '$wallet/common/hooks/use_wallet_privacy'
import {
  useWalletTorStatus, //
} from '$wallet/common/hooks/use_wallet_tor_status'

// utils
import { getLocale } from '$web-common/locale'
import { groupServersByOperator, isTorOn } from '$wallet/utils/privacy_utils'

// components
import {
  PageTitleHeader, //
} from '$wallet/page/components/card_headers/page_title_header'
import {
  WalletPageWrapper, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper'
import { Section } from '../shared-screen-components/section/section'
import { AccountItem } from './components/account_item/account_item'
import { IpAddressCard } from './components/ip_address_card/ip_address_card'
import {
  ServerOperatorItem, //
} from './components/server_operator_item/server_operator_item'

// styles
import { List } from '../shared-screen-components/list/list.style'

/** Shows what the servers of the wallet can learn about the user. */
export const Privacy = () => {
  // hooks
  const { torStatus, isLockdownModeOn } = useWalletTorStatus()
  const serverLogs = useWalletServerLogs()

  // queries
  const { accounts } = useAccountsQuery()
  const { data: networks = [] } = useGetNetworksQuery()

  // state
  const [ownIpAddress, setOwnIpAddress] = React.useState<string | null>()
  const [torIpAddresses, setTorIpAddresses] = React.useState<
    Record<string, string | null>
  >({})

  // memos
  const operators = React.useMemo(
    () => groupServersByOperator(serverLogs),
    [serverLogs],
  )

  // computed
  const isHidden = isTorOn(torStatus)
  const accountKeys = accounts
    .map((account) => account.accountId.uniqueKey)
    .join()

  // effects
  React.useEffect(() => {
    setOwnIpAddress(undefined)
    setTorIpAddresses({})
    if (torStatus !== BraveWallet.WalletTorStatus.kConnected || !accountKeys) {
      return
    }
    let isActive = true
    accountKeys.split(',').forEach(async (accountKey) => {
      const ipAddress = await getWalletIpAddress(accountKey)
      if (isActive) {
        setTorIpAddresses((prev) => ({ ...prev, [accountKey]: ipAddress }))
      }
    })
    return () => {
      isActive = false
    }
  }, [torStatus, accountKeys])

  // render
  return (
    <WalletPageWrapper
      wrapContentInBox
      cardHeader={
        <PageTitleHeader
          title={getLocale(S.BRAVE_WALLET_TOP_NAV_PRIVACY)}
          expandRoute={WalletRoutes.Privacy}
        />
      }
      useCardInPanel={true}
    >
      {torStatus !== undefined && (
        <>
          <IpAddressCard
            torStatus={torStatus}
            isLockdownModeOn={isLockdownModeOn}
            ipAddress={ownIpAddress}
            onShowIpAddress={async () =>
              setOwnIpAddress(await getWalletIpAddress(null))
            }
          />
          <Section
            title={getLocale(S.BRAVE_WALLET_PRIVACY_ACCOUNTS_TITLE)}
            description={getLocale(
              isHidden
                ? S.BRAVE_WALLET_PRIVACY_ACCOUNTS_TOR_DESCRIPTION
                : S.BRAVE_WALLET_PRIVACY_ACCOUNTS_DIRECT_DESCRIPTION,
            )}
            info={
              isHidden
                ? getLocale(S.BRAVE_WALLET_PRIVACY_ACCOUNTS_TOR_INFO)
                : undefined
            }
          >
            <List>
              {accounts.map((account) => (
                <AccountItem
                  key={account.accountId.uniqueKey}
                  account={account}
                  torStatus={torStatus}
                  ipAddress={
                    isHidden
                      ? torIpAddresses[account.accountId.uniqueKey]
                      : ownIpAddress
                  }
                />
              ))}
            </List>
          </Section>
        </>
      )}

      <Section
        title={getLocale(S.BRAVE_WALLET_PRIVACY_SERVERS_TITLE)}
        description={getLocale(S.BRAVE_WALLET_PRIVACY_SERVERS_DESCRIPTION)}
        info={getLocale(S.BRAVE_WALLET_PRIVACY_SERVERS_INFO)}
      >
        {operators.length > 0 && (
          <List>
            {operators.map((operator) => (
              <ServerOperatorItem
                key={operator.domain}
                operator={operator}
                accounts={accounts}
                networks={networks}
              />
            ))}
          </List>
        )}
      </Section>
    </WalletPageWrapper>
  )
}
