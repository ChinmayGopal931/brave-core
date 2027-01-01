// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import {
  setWalletLockdownMode,
  setWalletUseTor,
} from '$wallet/common/hooks/use_wallet_privacy'

// utils
import { getLocale } from '$web-common/locale'
import { isTorOn } from '$wallet/utils/privacy_utils'

// components
import {
  InfoIconTooltip, //
} from '$wallet/components/shared/info_icon_tooltip/info_icon_tooltip'

// styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import {
  InlineButton, //
} from '$wallet/page/screens/shared-screen-components/form/form.style'
import {
  CardWrapper,
  IpAddress,
  IpAddressIcon,
  TorToggle,
  TorToggles,
} from '../../privacy.style'

const { WalletTorStatus } = BraveWallet

interface CardTexts {
  title: string
  description: string
  info?: string
}

const NO_TOR_TEXTS = {
  title: S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_VISIBLE_TITLE,
  description: S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_VISIBLE_DESCRIPTION,
}

const TEXTS: Record<BraveWallet.WalletTorStatus, CardTexts> = {
  [WalletTorStatus.kUnavailable]: NO_TOR_TEXTS,
  [WalletTorStatus.kOff]: NO_TOR_TEXTS,
  [WalletTorStatus.kBlocked]: {
    title: S.BRAVE_WALLET_PRIVACY_TOR_BLOCKED_TITLE,
    description: S.BRAVE_WALLET_PRIVACY_TOR_BLOCKED_DESCRIPTION,
  },
  [WalletTorStatus.kConnecting]: {
    title: S.BRAVE_WALLET_PRIVACY_TOR_CONNECTING_TITLE,
    description: S.BRAVE_WALLET_PRIVACY_TOR_CONNECTING_DESCRIPTION,
  },
  [WalletTorStatus.kConnected]: {
    title: S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_HIDDEN_TITLE,
    description: S.BRAVE_WALLET_PRIVACY_TOR_CONNECTED_DESCRIPTION,
    info: S.BRAVE_WALLET_PRIVACY_TOR_CONNECTED_INFO,
  },
}

const LOCKDOWN_MODE_TEXTS: CardTexts = {
  title: S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_HIDDEN_TITLE,
  description: S.BRAVE_WALLET_PRIVACY_LOCKDOWN_MODE_DESCRIPTION,
}

interface Props {
  torStatus: BraveWallet.WalletTorStatus
  isLockdownModeOn: boolean
  /** The address of the user. Null if the server that tells it didn't answer. */
  ipAddress?: string | null
  onShowIpAddress: () => Promise<void>
}

/** Tells whether servers see the IP address of the user. */
export const IpAddressCard = ({
  torStatus,
  isLockdownModeOn,
  ipAddress,
  onShowIpAddress,
}: Props) => {
  // state
  const [isLoading, setIsLoading] = React.useState(false)

  // computed
  const isOn = isTorOn(torStatus)
  const hasWarning = torStatus !== WalletTorStatus.kConnected
  const { title, description, info } =
    isLockdownModeOn && !hasWarning ? LOCKDOWN_MODE_TEXTS : TEXTS[torStatus]

  // render
  return (
    <CardWrapper hasWarning={hasWarning}>
      <IpAddressIcon
        name={isLockdownModeOn ? 'lock' : isOn ? 'product-tor' : 'eye-on'}
        hasWarning={hasWarning}
      />
      <Column
        alignItems='flex-start'
        flex='1 1 240px'
        gap='8px'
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
            {getLocale(title)}
          </Text>
          {info && <InfoIconTooltip text={getLocale(info)} />}
        </Row>
        {!isOn && ipAddress && <IpAddress isLarge>{ipAddress}</IpAddress>}
        <Text
          variant='default.regular'
          textColor='secondary'
          textAlign='left'
        >
          {getLocale(description)}
        </Text>
        {!isOn && !ipAddress && (
          <Row
            flexWrap='wrap'
            gap='12px'
            justifyContent='flex-start'
          >
            <InlineButton
              kind='outline'
              size='small'
              isLoading={isLoading}
              onClick={async () => {
                setIsLoading(true)
                await onShowIpAddress()
                setIsLoading(false)
              }}
            >
              {getLocale(S.BRAVE_WALLET_PRIVACY_SHOW_IP_ADDRESS)}
            </InlineButton>
            {ipAddress === null && !isLoading && (
              <Text
                variant='default.regular'
                textColor='secondary'
              >
                {getLocale(S.BRAVE_WALLET_PRIVACY_NO_ANSWER)}
              </Text>
            )}
          </Row>
        )}
      </Column>
      {torStatus !== WalletTorStatus.kUnavailable && (
        <TorToggles>
          <TorToggle
            checked={isOn}
            disabled={isLockdownModeOn}
            onChange={({ checked }) => setWalletUseTor(checked)}
          >
            <Text
              variant='default.semibold'
              textColor='primary'
            >
              {getLocale(S.BRAVE_WALLET_PRIVACY_USE_TOR)}
            </Text>
          </TorToggle>
          <Row
            gap='8px'
            width='unset'
          >
            <InfoIconTooltip
              text={getLocale(S.BRAVE_WALLET_PRIVACY_LOCKDOWN_MODE_INFO)}
            />
            <TorToggle
              checked={isLockdownModeOn}
              disabled={
                !isLockdownModeOn && torStatus === WalletTorStatus.kBlocked
              }
              onChange={({ checked }) => setWalletLockdownMode(checked)}
            >
              <Text
                variant='default.semibold'
                textColor='primary'
              >
                {getLocale(S.BRAVE_WALLET_PRIVACY_LOCKDOWN_MODE)}
              </Text>
            </TorToggle>
          </Row>
        </TorToggles>
      )}
    </CardWrapper>
  )
}
