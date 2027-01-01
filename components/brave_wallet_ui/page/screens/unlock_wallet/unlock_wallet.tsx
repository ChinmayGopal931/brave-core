// Copyright (c) 2021 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'

import Alert from '@brave/nala/react/alert'
import { showAlert } from '@brave/nala/react/alertCenter'
import Button from '@brave/nala/react/button'
import Checkbox from '@brave/nala/react/checkbox'
import Icon from '@brave/nala/react/icon'

// Constants
import {
  LOCAL_STORAGE_KEYS, //
} from '../../../common/constants/local-storage-keys'
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// Utils
import { getLocale } from '../../../../common/locale'
import { openWalletRouteTab } from '../../../utils/routes-utils'
import { UISelectors } from '../../../common/selectors'
import { useSafeUISelector } from '../../../common/hooks/use-safe-selector'
import { useTouchId } from '$wallet/common/hooks/use_touch_id'
import { useUnlockWalletMutation } from '../../../common/slices/api.slice'
import getWalletAPIProxy from '../../../common/async/bridge'

// Components
import {
  PasswordInput, //
} from '../../../components/shared/password-input/password-input-v2'

// Styled Components
import {
  StyledWrapper,
  Title,
  Description,
  PageIcon,
  InputColumn,
  UnlockButton,
  InputLabel,
  DoubleTapIcon,
  AndroidLockScreenWrapper,
  BraveLogo,
} from './unlock_wallet.style'
import { VerticalSpace, Row, Text } from '../../../components/shared/style'

// Touch ID only asks by itself on a page that was just opened, not when the
// wallet locks itself.
const JUST_OPENED_MS = 5000

export const UnlockWallet = () => {
  // redux
  const isPanel = useSafeUISelector(UISelectors.isPanel)
  const isMobile = useSafeUISelector(UISelectors.isMobile)

  // routing
  const history = useHistory()

  // state
  const [password, setPassword] = React.useState('')
  const [hasIncorrectPassword, setHasIncorrectPassword] = React.useState(false)
  const [shouldEnableTouchId, setShouldEnableTouchId] = React.useState(false)
  const [hasTouchIdFailed, setHasTouchIdFailed] = React.useState(false)

  // hooks
  const touchId = useTouchId()
  const { enable: enableTouchId, unlock: unlockWithTouchId } = touchId

  // mutations
  const [attemptUnlockWallet] = useUnlockWalletMutation()

  // computed
  const disabled = password === ''

  // methods
  const onUnlocked = React.useCallback(() => {
    const sessionRoute = window.localStorage.getItem(
      LOCAL_STORAGE_KEYS.SAVED_SESSION_ROUTE,
    )
    history.push(sessionRoute || WalletRoutes.PortfolioAssets)
  }, [history])

  const unlockWallet = React.useCallback(async () => {
    const success = await attemptUnlockWallet(password).unwrap()
    setPassword('')
    if (success) {
      onUnlocked()
      if (shouldEnableTouchId && !(await enableTouchId(password))) {
        // The lock screen is gone, so it can't show the error itself.
        showAlert({
          type: 'error',
          content: getLocale(S.BRAVE_WALLET_TOUCH_ID_NOT_TURNED_ON),
          actions: [],
        })
      }
    } else {
      setHasIncorrectPassword(true)
    }
  }, [
    attemptUnlockWallet,
    password,
    shouldEnableTouchId,
    enableTouchId,
    onUnlocked,
  ])

  const onUseTouchId = React.useCallback(async () => {
    const result = await unlockWithTouchId()
    if (result === BraveWallet.WalletTouchIdResult.kUnlocked) {
      onUnlocked()
      return
    }
    const hasFailed = result === BraveWallet.WalletTouchIdResult.kFailed
    setHasTouchIdFailed(hasFailed)
    setShouldEnableTouchId(hasFailed)
  }, [unlockWithTouchId, onUnlocked])

  // effects
  React.useEffect(() => {
    const askForFingerprint = async () => {
      const { keyringService } = getWalletAPIProxy()
      // A website that opens the wallet must not open the prompt as well.
      if (!(await keyringService.hasPendingUnlockRequest()).pending) {
        await onUseTouchId()
      }
    }
    if (touchId.isEnabled && performance.now() < JUST_OPENED_MS) {
      askForFingerprint()
    }
  }, [touchId.isEnabled, onUseTouchId])

  const handleKeyDown = React.useCallback(
    async (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter' && !disabled) {
        await unlockWallet()
      }
    },
    [unlockWallet, disabled],
  )

  const handlePasswordChanged = React.useCallback(
    (value: string) => {
      setPassword(value)

      // clear error
      if (hasIncorrectPassword) {
        setHasIncorrectPassword(false)
      }
    },
    [hasIncorrectPassword],
  )

  const onShowRestore = React.useCallback(() => {
    if (isPanel) {
      openWalletRouteTab(WalletRoutes.Restore)
    } else {
      history.push(WalletRoutes.Restore)
    }
  }, [history, isPanel])

  const onDoubleTap = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Event detail is two for double clicks.
    if (e.detail === 2) {
      getWalletAPIProxy().pageHandler?.unlockWalletUI()
    }
  }

  // render
  if (isMobile) {
    return (
      <AndroidLockScreenWrapper onClick={onDoubleTap}>
        <DoubleTapIcon />
        <Text
          textSize='22px'
          textColor='primary'
        >
          {getLocale(S.BRAVE_WALLET_DOUBLE_TAP_SCREEN)}
        </Text>
        <Text
          textSize='16px'
          textColor='tertiary'
        >
          {getLocale(S.BRAVE_WALLET_UNLOCK_ANDROID_DESCRIPTION)}
        </Text>
      </AndroidLockScreenWrapper>
    )
  }

  return (
    <StyledWrapper>
      {isPanel && <BraveLogo />}
      <PageIcon />
      <Title>{getLocale(S.BRAVE_WALLET_UNLOCK_WALLET)}</Title>
      <Description>{getLocale(S.BRAVE_WALLET_LOCK_SCREEN_TITLE)}</Description>
      <InputColumn fullWidth={true}>
        <Row
          justifyContent='flex-start'
          padding='0px 4px'
          marginBottom={4}
        >
          <InputLabel
            textSize='12px'
            isBold={true}
          >
            {getLocale(S.BRAVE_WALLET_INPUT_LABEL_PASSWORD)}
          </InputLabel>
        </Row>
        <PasswordInput
          placeholder={getLocale(S.BRAVE_WALLET_ENTER_YOUR_PASSWORD)}
          onChange={handlePasswordChanged}
          onKeyDown={handleKeyDown}
          error={getLocale(S.BRAVE_WALLET_LOCK_SCREEN_ERROR)}
          hasError={hasIncorrectPassword}
          autoFocus={true}
          value={password}
        />
        {touchId.isAvailable && !touchId.isEnabled && (
          <Row
            justifyContent='flex-start'
            margin='16px 0px 0px 0px'
          >
            <Checkbox
              size='small'
              checked={shouldEnableTouchId}
              onChange={({ checked }) => setShouldEnableTouchId(checked)}
            >
              {getLocale(S.BRAVE_WALLET_USE_TOUCH_ID_NEXT_TIME)}
            </Checkbox>
          </Row>
        )}
        {hasTouchIdFailed && (
          <Row margin='16px 0px 0px 0px'>
            <Alert type='warning'>
              {getLocale(S.BRAVE_WALLET_TOUCH_ID_FAILED)}
            </Alert>
          </Row>
        )}
        <VerticalSpace space='24px' />
        <UnlockButton
          onClick={unlockWallet}
          isDisabled={disabled}
          kind='filled'
          size={isPanel ? 'medium' : 'large'}
        >
          {getLocale(S.BRAVE_WALLET_LOCK_SCREEN_BUTTON)}
        </UnlockButton>
        {touchId.isEnabled && (
          <>
            <UnlockButton
              onClick={onUseTouchId}
              kind='outline'
              size={isPanel ? 'medium' : 'large'}
            >
              <Icon
                slot='icon-before'
                name='biometric-login'
              />
              {getLocale(S.BRAVE_WALLET_UNLOCK_WITH_TOUCH_ID)}
            </UnlockButton>
            <Button
              onClick={touchId.disable}
              kind='plain-faint'
              size='small'
            >
              {getLocale(S.BRAVE_WALLET_TURN_OFF_TOUCH_ID)}
            </Button>
          </>
        )}
        <Button
          onClick={onShowRestore}
          kind='plain'
        >
          {getLocale(S.BRAVE_WALLET_WELCOME_RESTORE_BUTTON)}
        </Button>
      </InputColumn>
    </StyledWrapper>
  )
}
