// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import type { SolanaValidator } from '$wallet/utils/earn_rate_utils'

// utils
import { pickRandom } from '$wallet/utils/random-utils'

const CHOICE_COUNT = 5

/**
 * Picks validators by chance, but only once: the network is asked again every
 * few minutes, and that must not change who gets the SOL. One that stops being
 * good enough drops out.
 */
export const useValidatorChoice = (validators: SolanaValidator[] = []) => {
  // state
  const [pickedAddresses, setPickedAddresses] = React.useState<string[]>([])
  const [selectedAddress, setSelectedAddress] = React.useState<string>()

  if (!pickedAddresses.length && validators.length) {
    const addresses = pickRandom(validators, CHOICE_COUNT).map(
      ({ address }) => address,
    )
    setPickedAddresses(addresses)
    setSelectedAddress(addresses[0])
  }

  // computed
  const choices = pickedAddresses.flatMap(
    (picked) => validators.find(({ address }) => address === picked) ?? [],
  )

  return {
    choices,
    selected: choices.find(({ address }) => address === selectedAddress),
    select: setSelectedAddress,
  }
}
