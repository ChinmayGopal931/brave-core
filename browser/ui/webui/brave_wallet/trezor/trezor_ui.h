/* Copyright (c) 2021 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_TREZOR_TREZOR_UI_H_
#define BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_TREZOR_TREZOR_UI_H_

#include <memory>

#include "content/public/browser/web_ui.h"
#include "content/public/browser/webui_config.h"
#include "content/public/common/url_constants.h"
#include "ui/webui/untrusted_web_ui_controller.h"

namespace trezor {

class UntrustedTrezorUI : public ui::UntrustedWebUIController {
 public:
  explicit UntrustedTrezorUI(content::WebUI* web_ui);
  UntrustedTrezorUI(const UntrustedTrezorUI&) = delete;
  UntrustedTrezorUI& operator=(const UntrustedTrezorUI&) = delete;
  ~UntrustedTrezorUI() override;
};

// Disabled in lockdown mode, because the frame loads a website without Tor.
class UntrustedTrezorUIConfig : public content::WebUIConfig {
 public:
  UntrustedTrezorUIConfig();
  ~UntrustedTrezorUIConfig() override = default;

  // content::WebUIConfig:
  bool IsWebUIEnabled(content::BrowserContext* browser_context) override;
  std::unique_ptr<content::WebUIController> CreateWebUIController(
      content::WebUI* web_ui,
      const GURL& url) override;
};

}  // namespace trezor

#endif  // BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_TREZOR_TREZOR_UI_H_
