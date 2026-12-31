// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Label from '@brave/nala/react/label'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { SERVER_PURPOSES, ServerOperator } from '$wallet/utils/privacy_utils'

// components
import {
  CreateAccountIcon, //
} from '$wallet/components/shared/create-account-icon/create-account-icon'

// styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import {
  AccountIcons,
  ExpandIcon,
  KnownFacts,
  OperatorFacts,
  OperatorIcon,
  RequestCount,
  ServerList,
} from '../../privacy.style'
import { ListButton } from '$wallet/page/screens/shared-screen-components/list/list.style'

const MAX_ACCOUNT_ICONS = 5

interface Props {
  operator: ServerOperator
  accounts: BraveWallet.AccountInfo[]
  networks: BraveWallet.NetworkInfo[]
}

/** Shows what a company has learned. Its servers are in the details. */
export const ServerOperatorItem = ({ operator, accounts, networks }: Props) => {
  // state
  const [isExpanded, setIsExpanded] = React.useState(false)

  // computed
  const knownAccounts = accounts.filter((account) =>
    operator.accounts.includes(account.accountId.uniqueKey),
  )

  // methods
  const getPurpose = (host: string) =>
    SERVER_PURPOSES[host]
      ? getLocale(SERVER_PURPOSES[host])
      : networks
          .filter(({ rpcEndpoints }) =>
            rpcEndpoints.some(({ url }) => URL.parse(url)?.hostname === host),
          )
          .map(({ chainName }) => chainName)
          .join(', ')

  // render
  return (
    <Column>
      <ListButton
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((prev) => !prev)}
      >
        <OperatorIcon aria-hidden>
          {operator.name[0].toUpperCase()}
        </OperatorIcon>
        <OperatorFacts>
          <Column
            alignItems='flex-start'
            flex='1 1 160px'
          >
            <Text
              variant='default.semibold'
              textColor='primary'
              textAlign='left'
            >
              {operator.name}
            </Text>
            <Text
              variant='small.regular'
              textColor='tertiary'
              textAlign='left'
            >
              {formatLocale(S.BRAVE_WALLET_PRIVACY_SERVER_AND_REQUEST_COUNT, {
                $1: operator.servers.length.toLocaleString(),
                $2: operator.requestCount.toLocaleString(),
              })}
            </Text>
          </Column>
          <KnownFacts>
            {knownAccounts.length > 0 && (
              <Row
                gap='8px'
                width='unset'
              >
                <Text
                  variant='small.regular'
                  textColor='secondary'
                >
                  {knownAccounts.length === accounts.length
                    ? getLocale(S.BRAVE_WALLET_PRIVACY_KNOWS_ALL_ACCOUNTS)
                    : formatLocale(S.BRAVE_WALLET_PRIVACY_KNOWS_SOME_ACCOUNTS, {
                        $1: knownAccounts.length.toString(),
                        $2: accounts.length.toString(),
                      })}
                </Text>
                <AccountIcons
                  title={knownAccounts.map(({ name }) => name).join(', ')}
                  width='unset'
                >
                  {knownAccounts.slice(0, MAX_ACCOUNT_ICONS).map((account) => (
                    <CreateAccountIcon
                      key={account.accountId.uniqueKey}
                      account={account}
                      size='x-tiny'
                      round
                    />
                  ))}
                </AccountIcons>
              </Row>
            )}
            {/* A company can also know an account that the user has removed. */}
            {operator.accounts.length === 0 && (
              <Text
                variant='small.regular'
                textColor='tertiary'
              >
                {getLocale(S.BRAVE_WALLET_PRIVACY_KNOWS_NO_ACCOUNT)}
              </Text>
            )}
            <Label
              color={operator.sawIpAddress ? 'yellow' : 'green'}
              mode='default'
            >
              {getLocale(
                operator.sawIpAddress
                  ? S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_SEEN
                  : S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_HIDDEN,
              )}
            </Label>
          </KnownFacts>
        </OperatorFacts>
        <ExpandIcon
          name='carat-down'
          isExpanded={isExpanded}
        />
      </ListButton>
      {isExpanded && (
        <ServerList>
          {operator.servers.map(({ host, requestCount }) => {
            const purpose = getPurpose(host)
            return (
              <Row
                key={host}
                justifyContent='space-between'
                gap='16px'
              >
                <Column alignItems='flex-start'>
                  <Text
                    variant='small.semibold'
                    textColor='primary'
                    textAlign='left'
                  >
                    {purpose || host}
                  </Text>
                  {purpose && (
                    <Text
                      variant='xSmall.regular'
                      textColor='tertiary'
                      textAlign='left'
                    >
                      {host}
                    </Text>
                  )}
                </Column>
                <RequestCount
                  variant='small.regular'
                  textColor='tertiary'
                >
                  {formatLocale(S.BRAVE_WALLET_PRIVACY_REQUEST_COUNT, {
                    $1: requestCount.toLocaleString(),
                  })}
                </RequestCount>
              </Row>
            )
          })}
        </ServerList>
      )}
    </Column>
  )
}
