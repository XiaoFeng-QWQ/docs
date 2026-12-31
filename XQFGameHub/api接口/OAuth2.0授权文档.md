# OAuth 2.0 授权文档

> 项目：XQFGameHub
> 接口基础地址：`https://service-game.xiaofengqwq.com`
> 协议：**标准 OAuth 2.0（RFC 6749）** 授权码模式（Authorization Code）+ **PKCE（RFC 7636，S256）**
> 文档更新日期：2026-12-31

XQFGameHub 提供标准 OAuth 2.0 授权服务：第三方应用按标准流程引导用户在 XQFGameHub 登录并同意授权，再使用授权码换取 `access_token`，即可调用用户信息、站内通知等接口获取该用户授权范围内的信息。

> 积木（Brick）开放能力的 scope、排行榜 / 云存档等资源接口与前端 SDK 见 [积木（Brick）开发文档](/XQFGameHub/api接口/积木开发文档)。

## 1. 注册应用

在 XQFGameHub 网站的「账号中心 → OAuth 应用」创建应用，填写名称、简介、回调地址与需要的 scope：

- **回调地址**（`redirect_uri`）：1 个，必须为 `https://`（本地调试允许 `http://localhost` / `http://127.0.0.1`），不支持带账号密码或 URL fragment。
- **scope**：
  | scope | 说明 |
  |---|---|
  | `profile` | 基础资料（用户 ID、昵称、头像、注册时间） |
  | `email` | 邮箱地址（需用户单独确认） |
  | `notify` | 向该用户发送站内通知 |
- 创建成功后获得 `client_id` 和 `client_secret`（`client_secret` 只在创建/重置时显示一次，请妥善保存）。

## 2. 端点总览

| 端点 | 方法 | 说明 |
|---|---|---|
| `/oauth/authorize` | GET | 标准授权端点：引导用户在浏览器中完成授权 |
| `/oauth/token` | POST | 标准令牌端点：授权码换令牌 / refresh_token 刷新令牌 |
| `/oauth/userinfo` | GET | 获取授权用户信息（Bearer access_token） |
| `/oauth/revoke` | POST | 撤销令牌 |
| `/oauth/notify` | POST | 站内通知（XQFGameHub 扩展端点，需要 `notify` scope） |

## 3. 授权码流程

### 3.1 引导用户授权

在浏览器或弹窗中打开授权地址：

```text
GET https://service-game.xiaofengqwq.com/oauth/authorize
    ?response_type=code
    &client_id=YOUR_CLIENT_ID
    &redirect_uri=https://example.com/callback
    &scope=profile%20email
    &state=RANDOM_STATE
    &code_challenge=PKCE_CODE_CHALLENGE
    &code_challenge_method=S256
```

| 参数 | 必填 | 说明 |
|---|---|---|
| `response_type` | 是 | 固定为 `code` |
| `client_id` | 是 | 应用 ID |
| `redirect_uri` | 是 | 必须与应用登记的回调地址完全一致 |
| `scope` | 是 | 空格分隔的 scope 列表，必须在该应用允许的范围内 |
| `state` | 建议 | 随机串，回调时原样返回，用于防 CSRF |
| `code_challenge` | 是 | PKCE challenge，43~128 位 base64url 字符串 |
| `code_challenge_method` | 是 | 固定为 `S256` |

- 参数错误时返回 JSON：`{ "error": "...", "error_description": "..." }`。

### 3.2 用户在授权页确认

用户会在 XQFGameHub 的授权确认页看到应用名称与申请的 scope：

- 同意授权：浏览器重定向到 `redirect_uri?code=...&state=...`（`code` 有效期 10 分钟，只能使用一次）。
- 拒绝授权：浏览器重定向到 `redirect_uri?error=access_denied&state=...`。

### 3.3 用授权码换取令牌

```text
POST https://service-game.xiaofengqwq.com/oauth/token
Content-Type: application/x-www-form-urlencoded（也支持 JSON）
```

| 参数 | 必填 | 说明 |
|---|---|---|
| `grant_type` | 是 | `authorization_code` |
| `code` | 是 | 上一步拿到的授权码 |
| `redirect_uri` | 是 | 必须与发起授权时一致 |
| `client_id` | 是 | 应用 ID |
| `client_secret` | 是 | 应用密钥 |
| `code_verifier` | 是 | PKCE 原始校验串 |

成功响应：

```json
{
  "access_token": "oa_...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "refresh_token": "or_...",
  "scope": "profile email"
}
```

### 3.4 刷新令牌

`grant_type=refresh_token`，传 `refresh_token`、`client_id`、`client_secret`。

- 刷新后旧的 `refresh_token` 与旧的 `access_token` 立即失效（轮换机制）。
- `access_token` 有效期 3600 秒；`refresh_token` 有效期 30 天，每次刷新都会换新。

令牌端点错误响应：

```json
{ "error": "invalid_client", "error_description": "..." }
```

常见 `error`：`invalid_client`（HTTP 401）、`invalid_grant`、`unsupported_grant_type`。

## 4. 获取用户信息

```text
GET https://service-game.xiaofengqwq.com/oauth/userinfo
Authorization: Bearer <access_token>
```

返回 JSON 对象（非 `success/data` 包络）：

- 含 `profile` scope：`id`、`nickname`、`avatar`、`created_at`。
- 含 `email` scope：额外返回 `email`。

## 5. 站内通知（扩展端点）

```text
POST https://service-game.xiaofengqwq.com/oauth/notify
Authorization: Bearer <access_token>
```

需要 `notify` scope，请求体：

```json
{
  "title": "标题（≤60 字）",
  "body": "正文（≤200 字）",
  "link": "/站内相对路径（可选）"
}
```

- `link` 仅支持站内相对路径，不允许 `//` 开头或站外 URL。
- 限流：每个应用对同一用户每分钟最多 10 次，超限返回 429 `rate_limited`。
- 成功返回 `{ "success": true, "data": { "sent": true } }`；缺少 scope 返回 403 `insufficient_scope`；令牌无效返回 401。

## 6. 撤销令牌

```text
POST https://service-game.xiaofengqwq.com/oauth/revoke
```

参数：`token`（`access_token` 或 `refresh_token` 均可）、`client_id`、`client_secret`（传入时会校验令牌归属）。

- 无论令牌是否存在，总是返回 HTTP 200。
- 用户也可以在 XQFGameHub「账号中心 → OAuth 应用」中随时撤销已授予的授权（撤销后该应用持有的全部令牌失效）。
