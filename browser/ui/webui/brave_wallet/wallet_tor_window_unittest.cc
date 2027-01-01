/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/browser/ui/webui/brave_wallet/wallet_tor_window.h"

#include "brave/browser/tor/tor_profile_service_factory.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "chrome/test/base/testing_browser_process.h"
#include "chrome/test/base/testing_profile.h"
#include "chrome/test/base/testing_profile_manager.h"
#include "components/prefs/pref_service.h"
#include "content/public/test/browser_task_environment.h"
#include "testing/gtest/include/gtest/gtest.h"
#include "url/gurl.h"

namespace brave_wallet {

TEST(WalletTorWindowTest, UrlCannotOpenInTabInLockdownMode) {
  content::BrowserTaskEnvironment task_environment;
  TestingProfileManager profile_manager(TestingBrowserProcess::GetGlobal());
  ASSERT_TRUE(profile_manager.SetUp());
  TestingProfile* profile = profile_manager.CreateTestingProfile("TestProfile");
  // Otherwise, the lockdown mode would open a window.
  TorProfileServiceFactory::SetTorDisabled(true);

  const GURL url("https://explorer.test/address/0x1");
  EXPECT_FALSE(MaybeOpenInTorWindow(profile, url));

  profile->GetPrefs()->SetBoolean(kBraveWalletLockdownMode, true);
  EXPECT_TRUE(MaybeOpenInTorWindow(profile, url));
}

}  // namespace brave_wallet
