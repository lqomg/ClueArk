# Apple 密钥（.p8）

将 Apple 下载的 `.p8` 放在此目录（Compose 挂载为容器内 `/app/keys`）。**勿将 `.p8` 提交到 git。**

## APNs（推送）

```bash
cp /path/to/AuthKey_XXXXXXXXXX.p8 ./AuthKey_XXXXXXXXXX.p8
```

根目录 `.env`：

```env
APNS_KEY_PATH=/app/keys/AuthKey_XXXXXXXXXX.p8
APNS_KEY_ID=XXXXXXXXXX
APNS_TEAM_ID=YOUR_TEAM_ID
APNS_BUNDLE_ID=com.example.app
APNS_PRODUCTION=true
```
