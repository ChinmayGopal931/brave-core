// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Button from '@brave/nala/react/button'

// Types
import { AccountPageTabs, BraveWallet } from '$wallet/constants/types'

// Selectors
import { useSafeUISelector } from '$wallet/common/hooks/use-safe-selector'
import { UISelectors } from '$wallet/common/selectors'

// Hooks
import {
  useStartShieldSyncMutation,
  useStopShieldSyncMutation,
} from '$wallet/common/slices/api.slice'
import {
  useAccountSyncStatus, //
} from '$wallet/common/hooks/use_is_account_syncing'

// Utils
import { formatLocale, getLocale } from '$web-common/locale'
import { makeAccountRoute, openTab } from '$wallet/utils/routes-utils'
import {
  getBlocksBehind,
  getSyncPercent,
  isOutOfSync,
} from '$wallet/utils/zcash_sync_utils'

// Styled Components
import {
  ProgressBar,
  ProgressRing,
  StyledWrapper,
  WarningIcon,
} from './shield_sync_status.style'
import { Row, Text } from '../style'

interface LabelProps {
  syncStatus: BraveWallet.ZCashShieldSyncStatus | undefined
}

/** For places without room for the bar. */
export const SyncingLabel = ({ syncStatus }: LabelProps) => {
  return (
    <Row
      width='unset'
      justifyContent='flex-start'
      gap='8px'
    >
      <ProgressRing />
      <Text
        variant='default.regular'
        textColor='primary'
      >
        {syncStatus
          ? formatLocale(S.BRAVE_WALLET_SYNCING_PERCENT, {
              $1: getSyncPercent(syncStatus).toString(),
            })
          : getLocale(S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON_IN_PROGRESS)}
      </Text>
    </Row>
  )
}

interface Props {
  account: BraveWallet.AccountInfo
  chainTipStatus: BraveWallet.ZCashChainTipStatus | null | undefined
  pendingBalance?: string
}

/** Shows nothing if the account has all blocks and no pending balance. */
export const ShieldSyncStatus = (props: Props) => {
  const { account, chainTipStatus, pendingBalance } = props

  // Selectors
  const isPanel = useSafeUISelector(UISelectors.isPanel)

  // Hooks
  const { isSyncing, syncStatus, hasSyncFailed } = useAccountSyncStatus(
    account.accountId,
  )

  // Mutations
  const [startShieldSync] = useStartShieldSyncMutation()
  const [stopShieldSync] = useStopShieldSyncMutation()

  // Computed
  const blocksBehind = getBlocksBehind(chainTipStatus)
  const showWarning = isOutOfSync(chainTipStatus) || hasSyncFailed

  // A sync without new blocks fails, so it isn't offered.
  const canSync = blocksBehind === undefined ? showWarning : blocksBehind > 0

  // Methods
  const onStartSync = React.useCallback(async () => {
    if (isPanel) {
      openTab(
        'brave://wallet'
          + makeAccountRoute(account, AccountPageTabs.AccountAssetsSub),
      )
      return
    }
    await startShieldSync(account.accountId)
  }, [account, isPanel, startShieldSync])

  const onPauseSync = React.useCallback(async () => {
    await stopShieldSync(account.accountId)
  }, [account, stopShieldSync])

  // render
  if (!isSyncing && !canSync && !pendingBalance) {
    return null
  }

  return (
    <StyledWrapper
      fullWidth={true}
      alignItems='flex-start'
    >
      {(isSyncing || canSync) && (
        <Row
          justifyContent='space-between'
          gap='16px'
        >
          {isSyncing ? (
            <SyncingLabel syncStatus={syncStatus} />
          ) : (
            <Row
              width='unset'
              gap='8px'
            >
              {showWarning && <WarningIcon />}
              <Text
                variant='default.regular'
                textColor='primary'
                textAlign='left'
              >
                {hasSyncFailed
                  ? getLocale(S.BRAVE_WALLET_SYNC_FAILED)
                  : blocksBehind === undefined
                    ? getLocale(S.BRAVE_WALLET_OUT_OF_SYNC_TITLE)
                    : formatLocale(
                        showWarning
                          ? S.BRAVE_WALLET_OUT_OF_SYNC_BLOCKS_BEHIND_TITLE
                          : S.BRAVE_WALLET_BLOCKS_BEHIND,
                        { $1: blocksBehind.toLocaleString() },
                      )}
              </Text>
            </Row>
          )}
          <Row
            width='unset'
            gap='16px'
          >
            {isSyncing && !!blocksBehind && (
              <Text
                variant='small.regular'
                textColor='tertiary'
              >
                {formatLocale(S.BRAVE_WALLET_BLOCKS_BEHIND, {
                  $1: blocksBehind.toLocaleString(),
                })}
              </Text>
            )}
            <Button
              kind='plain'
              size='tiny'
              onClick={isSyncing ? onPauseSync : onStartSync}
            >
              {isSyncing
                ? getLocale(S.BRAVE_WALLET_PAUSE)
                : getLocale(S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON)}
            </Button>
          </Row>
        </Row>
      )}
      {isSyncing && (
        <ProgressBar
          progress={syncStatus ? getSyncPercent(syncStatus) / 100 : 0}
        />
      )}
      {pendingBalance && (
        <Text
          variant='small.regular'
          textColor='secondary'
          textAlign='left'
        >
          {pendingBalance}
        </Text>
      )}
    </StyledWrapper>
  )
}
