// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// styles
import { SmallProgressRing } from '../../earn.style'

/** Takes the place of a rate that isn't known, or not known yet. */
export const NoRate = ({ isLoading }: { isLoading: boolean }) => (
  <>{isLoading ? <SmallProgressRing /> : '\u2013'}</>
)
