// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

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
import { CopyButton, CopyIcon } from './account_list_item.style'

interface Props {
  account: BraveWallet.AccountInfo
  isShieldedAccount: boolean
}

export const CopyAddressButton = ({ account, isShieldedAccount }: Props) => {
  // hooks
  const { isCopied, copyToClipboard } = useCopyToClipboard()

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
    // The endpoints log their errors. Without an address, no check mark shows.
    const address = await getAddress().catch(() => undefined)
    if (address) {
      await copyToClipboard(address)
    }
  }

  // render
  return (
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
  )
}
