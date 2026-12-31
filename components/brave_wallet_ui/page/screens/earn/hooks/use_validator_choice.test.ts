// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import type { SolanaValidator } from '$wallet/utils/earn_rate_utils'

// hooks
import { useValidatorChoice } from './use_validator_choice'

const makeValidators = (rate: number): SolanaValidator[] =>
  Array.from({ length: 50 }, (_, index) => ({
    address: `validator ${index}`,
    commission: 5,
    rate,
  }))

const renderChoice = () =>
  renderHook(
    ({ validators }: { validators: SolanaValidator[] }) =>
      useValidatorChoice(validators),
    { initialProps: { validators: [] as SolanaValidator[] } },
  )

const getAddresses = (validators: SolanaValidator[]) =>
  validators.map(({ address }) => address)

describe('useValidatorChoice', () => {
  it('picks validators as soon as there are any', () => {
    const { rerender, result } = renderChoice()
    expect(result.current.choices).toEqual([])
    expect(result.current.selected).toBeUndefined()

    rerender({ validators: makeValidators(0.05) })
    expect(new Set(getAddresses(result.current.choices)).size).toBe(5)
    expect(result.current.selected).toBe(result.current.choices[0])
  })

  it('keeps the validators when their rates change', () => {
    const { rerender, result } = renderChoice()
    rerender({ validators: makeValidators(0.05) })
    const addresses = getAddresses(result.current.choices)
    act(() => result.current.select(addresses[3]))

    rerender({ validators: makeValidators(0.06).reverse() })
    expect(getAddresses(result.current.choices)).toEqual(addresses)
    expect(result.current.selected).toEqual({
      address: addresses[3],
      commission: 5,
      rate: 0.06,
    })
  })

  it('never selects another validator by itself', () => {
    const { rerender, result } = renderChoice()
    const validators = makeValidators(0.05)
    rerender({ validators })
    const addresses = getAddresses(result.current.choices)

    rerender({
      validators: validators.filter(({ address }) => address !== addresses[0]),
    })
    expect(getAddresses(result.current.choices)).toEqual(addresses.slice(1))
    expect(result.current.selected).toBeUndefined()
  })
})
