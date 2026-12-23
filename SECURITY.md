# 安全政策 / Security policy

## 回報漏洞 / Reporting a vulnerability

不要在公開的 issue 寫漏洞細節。

1. 到這個 repo 的 **Security** 分頁，按 **Report a vulnerability** 私下回報。
2. 沒有這個按鈕時，開一個 issue，只寫「想回報安全問題」，不寫細節。維護者會提供私下聯絡的方式。

請寫出受影響的部分（公開網站、CMS、後端或 workflow）、重現步驟，以及可能的後果。這是個人維護的專案，沒有回覆時限的承諾，也沒有獎金。

Do not put details of a vulnerability in a public issue. Use **Security → Report a vulnerability** in this repository. If there is no such button, open an issue that says only that you want to report a security problem, and the maintainer will give you a private contact. Include the affected part (public site, CMS, backend or workflows), the steps to reproduce it, and the impact. One person maintains this project, so there is no promised response time and no bounty.

## 支援的版本 / Supported versions

只有 `main` 與最新的 [release](https://github.com/Hack-Ray/personal-blog/releases/latest) 會收到修正，舊版本不會另外修補。Fork 用 Sync fork 取得修正，做法見 [README](README.md) 的「跟上原 repo 的更新」。

Only `main` and the latest [release](https://github.com/Hack-Ray/personal-blog/releases/latest) get fixes; older versions are not patched. A fork gets them through Sync fork; see "Keep your fork up to date" in the [README](README.md).

## 範圍 / Scope

- 公開網站是靜態檔案，沒有登入，也不保存訪客資料。
- CMS 只給一位管理員使用，預設只聽 `127.0.0.1`。雲端做法的登入與網路設定見 [`docs/cloud-ec2.md`](docs/cloud-ec2.md)。
- Fork 自己的網站、token 與雲端帳號由 fork 的擁有者負責。

The public site is static files with no sign-in and no stored visitor data. The CMS has one administrator and listens on `127.0.0.1` by default. The owner of a fork is responsible for its site, tokens and cloud accounts.
