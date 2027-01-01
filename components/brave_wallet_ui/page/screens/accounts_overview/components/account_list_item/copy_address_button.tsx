// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Dialog from '@brave/nala/react/dialog'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { formatLocale, getLocale } from '$web-common/locale'

// queries
import {
  useGenerateReceiveAddressMutation,
  useRenewShieldedAddressMutation,
} from '$wallet/common/slices/api.slice'

// hooks
import { useCopyToClipboard } from '$wallet/common/hooks/use-copy-to-clipboard'

// components
import { Tooltip } from '$wallet/components/shared/tooltip'

// styles
import {
  CopyButton,
  CopyIcon,
  ManualCopyAddress,
} from './account_list_item.style'

interface Props {
  account: BraveWallet.AccountInfo
  isShieldedAccount: boolean
}

// All rows share one clipboard. A slow lookup must yield to a newer click
// even if the other account's button is a separate component.
let latestCopyRequest = 0

export const CopyAddressButton = ({ account, isShieldedAccount }: Props) => {
  // hooks
  const { isCopied, copyToClipboard, resetCopyState } = useCopyToClipboard()
  const [error, setError] = React.useState<{ address?: string }>()
  const request = React.useRef(0)

  // An address that finishes loading after leaving the row must not be copied.
  React.useEffect(() => {
    resetCopyState()
    setError(undefined)
    return () => {
      request.current = 0
    }
  }, [account.accountId.uniqueKey, isShieldedAccount, resetCopyState])

  // mutations
  const [generateReceiveAddress] = useGenerateReceiveAddressMutation()
  const [renewShieldedAddress] = useRenewShieldedAddressMutation()

  // methods
  const getAddress = async () => {
    if (isShieldedAccount) {
      const { orchardAddress } = await renewShieldedAddress(
        account.accountId,
      ).unwrap()
      return orchardAddress
    }
    return (
      account.address
      || (await generateReceiveAddress(account.accountId).unwrap())
    )
  }

  const onCopyAddress = async () => {
    const current = ++latestCopyRequest
    request.current = current
    const isCurrent = () =>
      current === latestCopyRequest && current === request.current
    resetCopyState()
    const address = await getAddress().catch(() => undefined)
    if (!isCurrent()) {
      return
    }
    if (!address) {
      setError({})
      return
    }
    const copied = await copyToClipboard(address)
    if (!copied && isCurrent()) {
      setError({ address })
    }
  }

  // render
  return (
    <>
      <Tooltip
        text={getLocale(
          isShieldedAccount
            ? S.BRAVE_WALLET_COPY_NEW_ADDRESS
            : S.BRAVE_WALLET_COPY_ADDRESS,
        )}
        actionText={getLocale(
          isShieldedAccount
            ? S.BRAVE_WALLET_NEW_ADDRESS_COPIED
            : S.BRAVE_WALLET_BUTTON_COPIED,
        )}
        isActionVisible={isCopied}
      >
        <CopyButton
          aria-label={formatLocale(S.BRAVE_WALLET_COPY_ADDRESS_OF_ACCOUNT, {
            $1: account.name,
          })}
          onClick={onCopyAddress}
        >
          <CopyIcon
            name={isCopied ? 'check-normal' : 'copy'}
            isCopied={isCopied}
          />
        </CopyButton>
      </Tooltip>
      {error && (
        <Dialog
          isOpen
          onClose={() => setError(undefined)}
        >
          <div slot='title'>{account.name}</div>
          <div role='alert'>
            {getLocale(
              error.address
                ? S.BRAVE_WALLET_COPY_ADDRESS_FAILED
                : S.BRAVE_WALLET_RECEIVE_ADDRESS_UNAVAILABLE,
            )}
          </div>
          {error.address && (
            <ManualCopyAddress
              variant='default.regular'
              textColor='primary'
            >
              {error.address}
            </ManualCopyAddress>
          )}
        </Dialog>
      )}
    </>
  )
}
