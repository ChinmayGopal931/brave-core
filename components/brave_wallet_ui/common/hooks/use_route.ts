// Copyright (c) 2025 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.
import * as React from 'react'
import { useHistory } from 'react-router-dom'

export const useRoute = () => {
  // Routing
  const history = useHistory()

  // Methods
  const openOrPushRoute = React.useCallback(
    (route: string) => history.push(route),
    [history],
  )
  return { openOrPushRoute }
}
