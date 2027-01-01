/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/browser/ui/webui/brave_wallet/wallet_privacy_handler.h"

#include <memory>
#include <tuple>

#include "base/functional/bind.h"
#include "base/memory/raw_ptr.h"
#include "base/test/test_future.h"
#include "brave/browser/tor/tor_profile_service_factory.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/common/wallet_privacy.mojom.h"
#include "brave/components/tor/mock_tor_launcher_factory.h"
#include "brave/components/tor/tor_control_event.h"
#include "brave/components/tor/tor_launcher_factory.h"
#include "brave/components/tor/tor_launcher_observer.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/test/base/testing_browser_process.h"
#include "chrome/test/base/testing_profile.h"
#include "chrome/test/base/testing_profile_manager.h"
#include "components/prefs/pref_service.h"
#include "content/public/test/browser_task_environment.h"
#include "mojo/public/cpp/bindings/receiver.h"
#include "mojo/public/cpp/bindings/remote.h"
#include "testing/gmock/include/gmock/gmock.h"
#include "testing/gtest/include/gtest/gtest.h"

namespace brave_wallet {

namespace {

class TestObserver : public mojom::WalletPrivacyObserver {
 public:
  mojo::PendingRemote<mojom::WalletPrivacyObserver> BindNewRemote() {
    return receiver_.BindNewPipeAndPassRemote();
  }

  // Returns the status of Tor and whether lockdown mode is on. Each change has
  // to be taken before the next one.
  std::tuple<mojom::WalletTorStatus, bool> TakeChange() {
    return change_.Take();
  }

  mojom::WalletTorStatus TakeTorStatus() { return std::get<0>(TakeChange()); }

  // mojom::WalletPrivacyObserver:
  void OnTorStatusChanged(mojom::WalletTorStatus status,
                          bool is_lockdown_mode_on) override {
    change_.SetValue(status, is_lockdown_mode_on);
  }

 private:
  base::test::TestFuture<mojom::WalletTorStatus, bool> change_;
  mojo::Receiver<mojom::WalletPrivacyObserver> receiver_{this};
};

}  // namespace

class WalletPrivacyHandlerUnitTest : public testing::Test {
 public:
  void SetUp() override {
    testing::Mock::AllowLeak(&tor_launcher());
    EXPECT_CALL(tor_launcher(), IsTorConnected)
        .WillRepeatedly(testing::ReturnPointee(&is_tor_connected_));
    TorLauncherFactory::SetTorLauncherFactoryForTesting(&tor_launcher());
    ASSERT_TRUE(profile_manager_.SetUp());
    profile_ = profile_manager_.CreateTestingProfile("TestProfile");
    handler_ = std::make_unique<WalletPrivacyHandler>(
        mojo::Remote<mojom::WalletPrivacyHandler>()
            .BindNewPipeAndPassReceiver(),
        profile_);
    handler_->AddObserver(observer_.BindNewRemote());
  }

  void TearDown() override {
    handler_.reset();
    TorLauncherFactory::SetTorLauncherFactoryForTesting(nullptr);
    testing::Mock::VerifyAndClear(&tor_launcher());
  }

  WalletPrivacyHandler& handler() { return *handler_; }
  TestObserver& observer() { return observer_; }

  PrefService& prefs() { return *profile_->GetPrefs(); }

  bool UsesTor() { return prefs().GetBoolean(kBraveWalletUseTor); }

  bool IsLockdownModeOn() {
    return prefs().GetBoolean(kBraveWalletLockdownMode);
  }

  bool IsTorStarted() {
    return profile_->HasOffTheRecordProfile(Profile::OTRProfileID::TorID());
  }

  mojom::WalletTorStatus GetTorStatus() {
    base::test::TestFuture<mojom::WalletTorStatus, bool> status;
    handler_->GetTorStatus(status.GetCallback());
    return status.Get<0>();
  }

  void StopTorWithoutEvent() { is_tor_connected_ = false; }

  void ConnectTor() {
    is_tor_connected_ = true;
    tor_launcher().NotifyObservers(
        base::BindRepeating([](TorLauncherObserver& observer) {
          observer.OnTorCircuitEstablished(/*result=*/true);
        }));
  }

  void CrashTor() {
    is_tor_connected_ = false;
    tor_launcher().NotifyObservers(
        base::BindRepeating([](TorLauncherObserver& observer) {
          observer.OnTorCrashed(/*pid=*/1);
        }));
  }

 private:
  static MockTorLauncherFactory& tor_launcher() {
    return MockTorLauncherFactory::GetInstance();
  }

  content::BrowserTaskEnvironment task_environment_;
  bool is_tor_connected_ = false;
  TestingProfileManager profile_manager_{TestingBrowserProcess::GetGlobal()};
  raw_ptr<TestingProfile> profile_ = nullptr;
  TestObserver observer_;
  std::unique_ptr<WalletPrivacyHandler> handler_;
};

TEST_F(WalletPrivacyHandlerUnitTest, TellsWhenTorStatusChanges) {
  EXPECT_EQ(GetTorStatus(), mojom::WalletTorStatus::kOff);

  handler().SetUseTor(true);
  EXPECT_TRUE(UsesTor());
  EXPECT_TRUE(IsTorStarted());
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnecting);

  ConnectTor();
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnected);

  CrashTor();
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnecting);

  handler().SetUseTor(false);
  EXPECT_FALSE(UsesTor());
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kOff);
}

TEST_F(WalletPrivacyHandlerUnitTest, TracksCircuitLossAndRecovery) {
  // Read the actual state updated by the Tor control event before observers
  // are notified, instead of setting the mock's answer independently.
  auto& launcher = MockTorLauncherFactory::GetInstance();
  EXPECT_CALL(launcher, IsTorConnected).WillRepeatedly([&launcher] {
    return launcher.TorLauncherFactory::IsTorConnected();
  });
  handler().SetUseTor(true);
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnecting);
  for (int i = 0; i < 2; ++i) {
    launcher.OnTorEvent(tor::TorControlEvent::STATUS_CLIENT,
                        "NOTICE CIRCUIT_ESTABLISHED", {});
    EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnected);
    launcher.OnTorEvent(tor::TorControlEvent::STATUS_CLIENT,
                        "NOTICE CIRCUIT_NOT_ESTABLISHED", {});
    ASSERT_EQ(GetTorStatus(), mojom::WalletTorStatus::kConnecting);
    EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnecting);
  }
}

TEST_F(WalletPrivacyHandlerUnitTest, StartsTorIfWalletUsesIt) {
  EXPECT_EQ(GetTorStatus(), mojom::WalletTorStatus::kOff);
  EXPECT_FALSE(IsTorStarted());

  prefs().SetBoolean(kBraveWalletUseTor, true);
  EXPECT_FALSE(IsTorStarted());
  EXPECT_EQ(GetTorStatus(), mojom::WalletTorStatus::kConnecting);
  EXPECT_TRUE(IsTorStarted());
}

TEST_F(WalletPrivacyHandlerUnitTest, SeesThatTorStoppedWithoutEvent) {
  handler().SetUseTor(true);
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnecting);
  ConnectTor();
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnected);

  StopTorWithoutEvent();
  EXPECT_EQ(GetTorStatus(), mojom::WalletTorStatus::kConnecting);
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnecting);
}

TEST_F(WalletPrivacyHandlerUnitTest, TorIsBlockedWhileItIsDisabled) {
  handler().SetUseTor(true);
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kConnecting);

  TorProfileServiceFactory::SetTorDisabled(true);
  EXPECT_TRUE(UsesTor());
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kBlocked);

  handler().SetUseTor(false);
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kUnavailable);

  handler().SetUseTor(true);
  EXPECT_FALSE(UsesTor());

  TorProfileServiceFactory::SetTorDisabled(false);
  EXPECT_EQ(observer().TakeTorStatus(), mojom::WalletTorStatus::kOff);
}

TEST_F(WalletPrivacyHandlerUnitTest, LockdownModeTurnsTorOnButNotOffAgain) {
  handler().SetLockdownMode(true);
  EXPECT_TRUE(IsLockdownModeOn());
  EXPECT_TRUE(UsesTor());
  EXPECT_TRUE(IsTorStarted());
  EXPECT_EQ(observer().TakeChange(),
            std::tuple(mojom::WalletTorStatus::kConnecting, true));

  handler().SetLockdownMode(false);
  EXPECT_FALSE(IsLockdownModeOn());
  EXPECT_TRUE(UsesTor());
  EXPECT_EQ(observer().TakeChange(),
            std::tuple(mojom::WalletTorStatus::kConnecting, false));
}

TEST_F(WalletPrivacyHandlerUnitTest, LockdownModeNeedsTorThoughItIsTurnedOff) {
  handler().SetLockdownMode(true);
  handler().SetUseTor(false);
  EXPECT_FALSE(UsesTor());
  EXPECT_EQ(GetTorStatus(), mojom::WalletTorStatus::kConnecting);
}

TEST_F(WalletPrivacyHandlerUnitTest, LockdownModeOnlyStartsWhileTorIsEnabled) {
  TorProfileServiceFactory::SetTorDisabled(true);
  handler().SetLockdownMode(true);
  EXPECT_FALSE(IsLockdownModeOn());
  EXPECT_FALSE(UsesTor());

  TorProfileServiceFactory::SetTorDisabled(false);
  handler().SetLockdownMode(true);
  EXPECT_TRUE(IsLockdownModeOn());

  TorProfileServiceFactory::SetTorDisabled(true);
  EXPECT_EQ(GetTorStatus(), mojom::WalletTorStatus::kBlocked);
  handler().SetLockdownMode(false);
  EXPECT_FALSE(IsLockdownModeOn());
}

}  // namespace brave_wallet
