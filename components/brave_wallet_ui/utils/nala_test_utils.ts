// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, fireEvent, screen } from '@testing-library/react'

const getShadowRoot = (element: Element | null): ShadowRoot | undefined =>
  element
    ? (element.shadowRoot ?? getShadowRoot(element.parentElement))
    : undefined

/**
 * Returns the real buttons or fields of the Nala components with this text.
 * They are in a shadow root, which Testing Library doesn't search.
 */
const getControls = <Tag extends 'button' | 'input'>(text: string, tag: Tag) =>
  screen
    .getAllByText(text)
    .flatMap((element) => getShadowRoot(element)?.querySelector(tag) ?? [])

const getOnly = <Control>(controls: Control[]) => {
  expect(controls).toHaveLength(1)
  return controls[0]
}

export const getButtons = (text: string) => getControls(text, 'button')

export const getButton = (text: string) => getOnly(getButtons(text))

export const getInput = (text: string) => getOnly(getControls(text, 'input'))

export const clickButton = (text: string) =>
  act(async () => getButton(text).click())

export const clickCheckbox = (text: string) =>
  act(async () => getInput(text).click())

export const typeText = (label: string, value: string) =>
  act(async () => {
    fireEvent.input(getInput(label), { target: { value } })
  })
