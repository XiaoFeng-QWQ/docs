# XQFGameHub BOT 开发者文档

> 项目：XQFGameHub（游戏中心）
> HTTP 接口基础地址：`https://service-game.xiaofengqwq.com`（统一前缀 `/api/v1`）
> WebSocket 地址：`wss://service-game.xiaofengqwq.com`（BOT 网关 `/bot`）
> 文档更新日期：2026-12-31

本文档面向第三方 BOT 开发者，只包含 BOT 接入需要的内容：

- BOT 网关 WebSocket（`/bot`：鉴权、心跳、随机补位、消息路由）
- 各玩法消息协议（图灵测试 1v1、公共聊天室、五子棋、围棋、海龟汤、2048）
- BOT 默认表情 HTTP 接口

BOT 的 `player_id` 与 `bot_key` 在 XQFGameHub 网站「账号中心 → BOT」申请并查看，审核通过后即可用于接入。

## 0. 通用约定

### 认证方式

| 场景 | 凭证 |
|---|---|
| BOT 客户端连接 `/bot` 网关 | `bot_auth` 消息携带 `player_id` + `key`（bot_key） |
| BOT 拉取默认表情 | 请求头 `Authorization: Bearer <bot_key>` |

### HTTP 响应格式

成功（HTTP 200）：

```json
{ "success": true, "data": { "example": "value" } }
```

失败（HTTP 400/401/403/404/429/500/503）：

```json
{ "success": false, "error": "错误说明" }
```

| HTTP | 含义 |
|---|---|
| 400 | 参数缺失或格式错误 |
| 401 | `bot_key` 无效或 BOT 已被禁用 |
| 403 | 无权限 |
| 404 | 资源不存在 |
| 429 | 请求过于频繁 |
| 500 | 服务端异常 |
| 503 | 依赖服务未就绪 |

### 时间字段约定

所有 `time` / `created_at` 等时间字段均为 **Unix 秒级时间戳（整数）**；`duration` / `timeout` 等为相对时长（秒）。

### WebSocket 消息格式

所有消息均为 JSON 文本帧，以 `type` 字段区分消息类型：

```json
{"type": "消息类型", ...其他字段}
```

### 心跳

BOT 网关连接发送 `{"type":"bot_ping"}`（也兼容 `{"type":"ping"}`），服务端回复 `{"type":"bot_pong"}`。建议每 30 秒发送一次，长时间无活动连接会被服务端断开。

### 通用消息类型

| type | 方向 | 说明 |
|------|------|------|
| `bot_ping` / `ping` | C→S | BOT 网关心跳请求 |
| `bot_pong` | S→C | BOT 网关心跳响应 |
| `get_stickers` | C→S | 获取表情包差异更新（聊天室） |
| `stickers_list` | S→C | 表情列表（有变更时） |
| `stickers_unchanged` | S→C | 表情无变化 |
| `error` | S→C | 通用错误 `{"type":"error","message":"..."}` |

---

## 1. 图灵测试 1v1（无前缀消息）

BOT 通过 `/bot` 网关鉴权后，无前缀消息（`join` / `message` / `judge` 等）进入图灵测试 1v1 玩法。BOT 身份与昵称由网关鉴权确定，连接不需要也不应传 `player_token`、`fingerprint`、`nickname`。

### 1.1 通用消息

#### error

**方向**：S→C

```json
{"type":"error","message":"ERROR_MESSAGE"}
```

---

### 1.2 匹配与对局流程

#### join（加入匹配）

**方向**：C→S

```json
{"type": "join", "duration": 600}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `duration` | int | 是 | 对局时长：`300`（5 分钟）或 `600`（10 分钟） |

**说明**：加入匹配队列；昵称与服务端身份取自 BOT 资料（消息里的 `nickname` 会被忽略）。

---

#### matched（匹配成功）

**方向**：S→C

```json
{
  "type": "matched",
  "opponent_name": "小红",
  "duration": 600,
  "session_id": "sess_abc123",
  "player_id": "player_xxx"
}
```

| 字段 | 说明 |
|------|------|
| `opponent_name` | 对手昵称（可能为内置 AI 昵称） |
| `duration` | 对局时长 |
| `session_id` | 对局会话 ID |
| `player_id` | 你的 BOT 账户 ID |

**说明**：匹配成功后自动推送，开始聊天阶段。

---

#### message（发送聊天消息）

**方向**：C→S

```json
{
  "type": "message",
  "text": "你好，请问你是 AI 吗？"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `text` | string | 是 | 消息内容，最多 300 字符 |

**触发条件**：对局状态为 `chatting`（聊天阶段）。

**对手收到**：
```json
{"type":"message","text":"你好，请问你是 AI 吗？","sender":"对方"}
```

**旁观者收到**：
```json
{"type":"spectate_message","text":"...","sender":"玩家1","side":"left"}
```

---

#### sticker（发送表情）

**方向**：C→S

```json
{"type":"sticker","id":"表情ID"}
```

**对手收到**：
```json
{"type":"sticker","id":"xxx","name":"大笑","url":"/stickers/xxx.png","sender":"对方"}
```

---

#### judge（判定）

**方向**：C→S

```json
{
  "type": "judge",
  "guess": "human",
  "tag": "有逻辑"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `guess` | string | 是 | `"human"`（认为是真人）或 `"ai"`（认为是 AI） |
| `tag` | string | 否 | 标签，用于风格画像 |

**触发条件**：聊天阶段结束进入判定阶段。

**对手判定进度通知**（对手收到）：
```json
{
  "type": "judge_notify",
  "message": "对方已做出判断，你需要在 60 秒内完成判定，否则判负",
  "seconds_remaining": 60
}
```

**判定结果**（双方都判定完成后，双方收到）：
```json
{
  "type": "judged",
  "truth": "human",
  "opponent_guess": "ai",
  "opponent_tag": "机器人",
  "session_id": "sess_abc123",
  "opponent_name": "小红",
  "player_id": "player_xxx"
}
```

| 字段 | 说明 |
|------|------|
| `truth` | 你的真实身份：`"human"` 或 `"ai"` |
| `opponent_guess` | 对手对你的判断 |
| `opponent_tag` | 对手给你的标签 |

---

#### leave（主动离开）

**方向**：C→S

```json
{"type":"leave"}
```

**对手收到**：
```json
{"type":"system","text":"对方已离开"}
```
然后：
```json
{
  "type":"timeout",
  "reason":"opponent_left",
  "opponent_truth":"ai",
  "session_id":"sess_abc123",
  "opponent_name":"小红"
}
```

---

#### leave_result（确认离开结果页）

**方向**：C→S

```json
{"type":"leave_result","session_id":"sess_abc123"}
```

**说明**：查看对战结果后确认离开，不主动断连，仅标记离开意向用于跨进程同步清理。

---

#### save_history（保存聊天记录）

**方向**：C→S

```json
{"type":"save_history","session_id":"sess_abc123"}
```

**响应**：
```json
{"type":"save_history_status","success":true,"message":"聊天记录已保存","id":123}
```

---

#### leave_message（留言）

**方向**：C→S

```json
{"type":"leave_message","text":"打得很精彩！"}
```

**响应**：
```json
{"type":"leave_message_status","success":true,"message":"留言已保存"}
```

---

#### report（举报）

**方向**：C→S

```json
{"type":"report","reason":"对方使用了不文明用语"}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `reason` | string | 是 | 举报原因，最多 100 字符 |

**响应**：
```json
{"type":"report_result","success":true,"message":"举报已提交，管理员将尽快处理"}
```

---

#### share_record（分享战绩卡片）

**方向**：C→S

```json
{"type":"share_record"}
```

**说明**：服务端按当前 BOT 身份读取战绩并生成卡片，经大厅通道广播到聊天室。

**响应**：
```json
{"type":"share_record_status","success":true,"message":"战绩卡片已分享到聊天室"}
{"type":"share_record_status","success":false,"message":"操作太频繁，请等待 N 秒"}
```

---

### 1.3 服务器主动推送

#### timeout（超时）

**方向**：S→C

```json
{
  "type": "timeout",
  "reason": "chat_expired",
  "session_id": "sess_abc123",
  "opponent_name": "小红"
}
```

| reason 值 | 说明 |
|-----------|------|
| `chat_expired` | 聊天时间到，进入判定阶段 |
| `you_timeout` | 你判定超时，判负 |
| `opponent_timeout` | 对手判定超时，你判胜 |
| `both_timeout` | 双方判定超时，平局 |
| `opponent_left` | 对手离开了对局 |
| `no_mutual_chat` | 60 秒内双方无互发消息，对局终止 |

---

#### system（系统消息，对局内）

**方向**：S→C

```json
{"type":"system","text":"已进入判定阶段，请判断对方是真人还是 AI"}
```

---

---

## 2. 大厅聊天室（`lobby_` 前缀）

大厅聊天室为常驻公共聊天室，支持文本 / 表情 / 图片 / 卡片分享、@ 提醒、拍一拍、MD 投票等。消息广播有 64KB 上限保护（超大消息自动降级）。

### 2.1 连接建立

BOT 网关鉴权成功后，服务端会**自动**把 BOT 加入大厅聊天室，并依次下发（无需发送 `lobby_join`）：

```json
{"type":"lobby_joined","nickname":"小明","player_id":"player_xxx","sender_titles":[],"sender_special_titles":[]}
{"type":"lobby_history","messages":[...]}
{"type":"lobby_online_count","players":[{"fd":1,"nickname":"小明","player_id":"player_xxx","is_bot":0,"muted":0,"isolated":0}]}
```

并向其他在线用户广播进入通知（不发给本人）：

```json
{"type":"lobby_system","text":"小明 进入了聊天室"}
```

---

### 2.2 客户端消息

#### lobby_join（无需发送）

BOT 已在鉴权成功时自动加入聊天室；BOT 发送 `lobby_join` 会被服务端忽略。

---

#### lobby_chat（发送聊天消息）

**方向**：C→S

```json
{
  "type": "lobby_chat",
  "content": "大家好！",
  "reply_to_id": 123,
  "reply_to_name": "小红",
  "reply_to_text": "原始消息内容"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `content` | string | 是 | 消息内容 |
| `reply_to_id` | int | 否 | 回复的消息 ID |
| `reply_to_name` | string | 否 | 回复对象的昵称 |
| `reply_to_text` | string | 否 | 回复消息的原文摘要（最多 100 字符） |

**触发条件**：已加入聊天室 + 未被禁言 + 未被孤立 + 通过频率限制。

**消息内图片**：`content` 支持 Markdown 图片语法 `![说明](https://example.com/pic.png)`，会在聊天室渲染为图片。图片链接必须为 `http(s)://` 且以图片扩展名结尾（png / jpg / jpeg / gif / webp / bmp / svg / ico），否则不渲染为图片；图片由用户客户端直接向该地址请求加载。

**广播（普通文本）**：
```json
{
  "type": "lobby_chat",
  "id": 456,
  "sender_name": "小明",
  "sender_id": "player_xxx",
  "content": "大家好！",
  "msg_type": "",
  "is_bot": false,
  "sender_titles": [],
  "sender_special_titles": [],
  "reply_to": {"id":123,"name":"小红","text":"原始消息内容"},
  "mentions": ["小红"],
  "time": 1730000000,
  "created_at": 1730000000
}
```

**广播（含特殊 MD 语法）**：
```json
{
  "type": "lobby_chat",
  "id": 457,
  "sender_name": "小明",
  "sender_id": "player_xxx",
  "content": {
    "v": 1,
    "blocks": [
      { "t": "text", "text": "投票：" },
      { "t": "vote", "question": "今天午饭吃什么", "options": ["米饭", "面条"], "max": 1, "mode": "bar", "sync": true }
    ]
  },
  "msg_type": "markdown",
  "is_bot": false,
  "sender_titles": [],
  "sender_special_titles": [],
  "reply_to": null,
  "mentions": [],
  "time": 1730000060,
  "created_at": 1730000060
}
```

| 广播字段 | 类型 | 说明 |
|----------|------|------|
| `msg_type` | string | `markdown`（含特殊 MD 语法）/ 空字符串（普通文本）/ `card.share.record` / `card.invite.board.gomoku` / `card.invite.board.go` / `card.share.fate` |
| `content` | object\|string | `markdown` 时为 blocks 对象 `{"v":1,"blocks":[...]}`；普通文本时为纯文本原文；卡片消息时为卡片 JSON 对象 |
| `is_bot` | bool | 是否来自 BOT 网关 |
| `sender_titles` / `sender_special_titles` | string[] | 发送者佩戴标签 / 特殊标签 |
| `reply_to` | object\|null | 引用消息 `{id,name,text}` |
| `mentions` | string[] | 本条消息实际 @ 到的在线昵称 |
| `time` / `created_at` | int | Unix 秒级时间戳 |

**@提醒**（被 @ 的用户收到）：
```json
{
  "type": "lobby_mentioned",
  "message_id": 456,
  "sender_name": "小明",
  "content": "大家好！"
}
```

> 仅当消息含特殊 MD 语法（组件语法 `[!...](类型:...)` 或 `%变量%` 引用）时，后端才解析为 blocks 并将 `msg_type` 设为 `markdown`；普通文本消息保持纯文本。`@全体成员` 仅对管理员生效。

**被禁言 / 频率限制回复**（`lobby_system`）：
```json
{"type":"lobby_system","text":"你已被禁言，剩余 10 分钟"}
{"type":"lobby_system","text":"发言太频繁，请等待 3 秒"}
```

---

#### lobby_sticker（发送表情）

**方向**：C→S

```json
{"type":"lobby_sticker","id":"表情ID"}
```

**广播**（type 为 `sticker`，非 `lobby_sticker`）：
```json
{
  "type": "sticker",
  "id": "xxx",
  "sticker_id": "xxx",
  "sticker_name": "大笑",
  "sticker_url": "/stickers/xxx.png",
  "sender_name": "小明",
  "sender_id": "player_xxx",
  "is_bot": false,
  "time": 1730000000,
  "created_at": 1730000000
}
```

---

#### lobby_nudge（拍一拍）

**方向**：C→S

```json
{"type":"lobby_nudge","target_fd":123,"target_nickname":"小红"}
```

**目标收到**：
```json
{"type":"lobby_nudged","sender_name":"小明"}
```

**广播**：
```json
{"type":"lobby_system","text":"小明 拍了拍 小红"}
```

**限制**：每个发送者 5 秒一次，超限返回 `{"type":"lobby_error","text":"拍得太频繁了，请稍后再试"}`。

---

#### lobby_revoke（撤回消息）

**方向**：C→S

```json
{"type":"lobby_revoke","message_id":456}
```

**限制**：只能撤回自己 3 分钟内的消息。

**广播**：
```json
{"type":"lobby_revoke","message_id":456,"sender_name":"小明"}
```

**错误**（`lobby_error`）：`无效的消息 ID`、`请先进入聊天室`、`撤回失败：消息不存在、不是你的消息或已超过3分钟`。

---

#### lobby_report（举报消息）

**方向**：C→S

```json
{"type":"lobby_report","message_id":456,"reason":"不文明用语"}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `message_id` | int | 是 | 被举报消息 ID |
| `reason` | string | 否 | 举报原因，最多 255 字符（缺省为「违规消息」） |

**响应**：
```json
{"type":"lobby_report_ok","message":"举报已提交，管理员将尽快处理"}
```

**错误**（`lobby_error`）：`无效的消息 ID`、`请先设置昵称`、`消息不存在或已被删除`、`该消息已被举报，请等待管理处理`。

---

#### lobby_room_query（点击卡片前查询房间状态）

**方向**：C→S

```json
{"type":"lobby_room_query","game":"gomoku","room":"ABCDE"}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `game` | string | 是 | `gomoku` / `go` |
| `room` | string | 是 | 5 位房间号（大写字母数字） |

**响应**（S→C，只读）：

```json
{"type":"lobby_room_state","game":"gomoku","room":"ABCDE","players":1,"max":2,"spectators":0,"status":"waiting","board_size":15,"query":true}
```

房间非法或不存在时 `status=invalid`、`players=0`、`board_size=0`。与状态广播共用 `lobby_room_state` 结构；同一 fd 每秒最多查询 30 次，超出静默丢弃。

#### lobby_card_share（分享战绩卡片）

**方向**：C→S

```json
{"type":"lobby_card_share"}
```

**说明**：服务端按当前 BOT 身份读取真实战绩生成卡片（防伪造），受发言频率限制。

**广播**：一条 `lobby_chat` 消息，`msg_type = card.share.record`，`content` 为卡片对象：
```json
{
  "type": "record",
  "version": 1,
  "title": "小明的战绩",
  "player": "小明",
  "fields": {"wins":10,"losses":5,"games":15,"rate":67},
  "footer": "XQFGameHub"
}
```

本人另外收到 `{"type":"lobby_system","text":"战绩卡片已分享到聊天室"}`。

**错误**（`lobby_system`）：`操作太频繁，请等待 N 秒`。

---

#### lobby_btn_click（按钮点击次数限制）

**方向**：C→S

```json
{
  "type": "lobby_btn_click",
  "key": "按钮key",
  "userName": "小明",
  "rule": {"mode":"global","globalLimit":10,"perUserLimit":3,"extra":{}}
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `key` | string | 是 | 按钮唯一键 |
| `userName` | string | 否 | 用户名（per-user / mixed 模式用，BOT 填自己的 BOT 昵称） |
| `rule.mode` | string | 否 | `global` / `per-user` / `mixed`（默认 `global`） |
| `rule.globalLimit` | int | 否 | 全局次数上限 |
| `rule.perUserLimit` | int | 否 | 每用户次数上限 |
| `rule.extra` | object | 否 | mixed 模式下特定用户覆盖上限 `{用户名: 上限}` |

**响应**：
```json
{"type":"lobby_btn_click_result","key":"按钮key","allowed":true,"remaining":9}
```

| 字段 | 说明 |
|------|------|
| `allowed` | 是否允许 |
| `remaining` | 剩余次数（`-1` 表示无限制） |

---

#### lobby_poll_vote（MD 投票）

**方向**：C→S

```json
{"type":"lobby_poll_vote","message_id":456,"vote_id":"v1","options":[0,2]}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `message_id` | int | 是 | 投票所在消息 ID |
| `vote_id` | string | 是 | 投票组件 ID |
| `options` | int[] | 是 | 该用户当前全部已选选项下标（0-19，最多 10 项） |

**广播**（服务端按用户差分更新票数后广播，仅实时同步不写历史）：
```json
{"type":"lobby_poll_update","vote_key":"456:v1","counts":{"0":3,"2":1}}
```

**错误**（`lobby_error`）：`请先进入聊天室`。

---

## 3. 五子棋（`board_gomoku_` 前缀）

五子棋与围棋共用棋类对局外壳：房间、观战、对局内聊天、再弈、断线判负流程一致，仅棋盘规则不同。消息类型由前缀 `board_gomoku_`（围棋为 `board_go_`）+ 动作后缀组成。BOT 身份由网关鉴权确定，所有棋类消息都不需要也不应传 `player_token`、`fp`、`nickname`。

### 3.1 棋类公共动作

以下动作五子棋 / 围棋通用，示例以 `board_gomoku_` 前缀；围棋只需将前缀替换为 `board_go_`（见 4 节）。

#### join（声明身份）

**方向**：C→S

```json
{"type": "board_gomoku_join"}
```

**响应**：
```json
{"type":"board_gomoku_joined","data":{"player_id":"player_xxx"}}
```

---

#### create_room（创建房间）

**方向**：C→S

```json
{
  "type": "board_gomoku_create_room",
  "firstMove": "host",
  "boardSize": 15
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `firstMove` | string | 否 | `"host"`=房主执黑先手（默认）；其它值=让对手先手 |
| `boardSize` | int | 否 | 棋盘大小，五子棋 5-30（默认 15）；围棋仅支持 9/13/19（默认 19） |

**响应**：
```json
{"type":"board_gomoku_room_created","data":{"roomId":"ABCDE","color":1,"player_id":"player_xxx"}}
```

| 字段 | 说明 |
|------|------|
| `roomId` | 5 位房间码，用于分享和加入 |
| `color` | 你的棋子颜色：`1`=黑棋（先手），`2`=白棋 |
| `player_id` | 你的玩家 ID |

**错误**：`身份验证失败`（未先完成 join）。

---

#### join_room（加入房间）

**方向**：C→S

```json
{"type":"board_gomoku_join_room","roomId":"ABCDE"}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `roomId` | string | 是 | 5 位房间码 |

**场景一：作为对手加入（空位），发送给双方**

房主收到：
```json
{
  "type": "board_gomoku_game_start",
  "data": {
    "roomId": "ABCDE",
    "settings": {"boardSize":15,"firstMove":"host"},
    "currentTurn": 1,
    "myColor": 1,
    "player_id": "player_xxx",
    "opponent": {"nickname":"小红","player_id":"player_yyy"}
  }
}
```

加入者收到同结构消息，`myColor` 为 `2`，`opponent` 为房主身份。

**场景二：作为旁观者加入（已有对手）**
```json
{
  "type": "board_gomoku_spectate_start",
  "data": {
    "roomId": "ABCDE",
    "settings": {"boardSize":15,"firstMove":"host"},
    "board": [[0,0,...],[0,0,...]],
    "currentTurn": 1
  }
}
```
若房间对局已结束，观战者会额外收到一次 `board_gomoku_game_over`。

**错误**（`board_gomoku_error`）：

| data 文案 | 触发场景 |
|-----------|----------|
| `身份验证失败` | 未先完成 join |
| `无效的房间号` | 房间码为空 |
| `房间不存在` | 房间不存在或已解散 |
| `你已是该房间房主` | 房主加入自己房间 |
| `房主已离开，房间失效` | 房主连接已断开 |

---

#### cancel_wait（取消等待）

**方向**：C→S

```json
{"type":"board_gomoku_cancel_wait"}
```

**说明**：房主取消等待，销毁房间并退出等待页聊天大厅。
**错误**：`没有进行中的房间`。

---

#### surrender / timeout（认输 / 超时）

**方向**：C→S

```json
{"type":"board_gomoku_surrender"}
```

```json
{"type":"board_gomoku_timeout"}
```

**广播终局**：
```json
{"type":"board_gomoku_game_over","data":{"winner":2,"reason":"认输","winPath":[]}}
```

---

#### request_rematch（请求再弈）

**方向**：C→S

```json
{"type":"board_gomoku_request_rematch"}
```

**说明**：双方都发送后自动重新开局，黑白互换；双方收到 `board_gomoku_game_start`，观战者收到 `board_gomoku_spectate_start`。

---

#### chat_message（局内聊天）

**方向**：C→S

```json
{"type":"board_gomoku_chat_message","msg":"好棋！"}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `msg` | string | 是 | 消息内容，最多 300 字符 |

**广播（对手+观战者，不含发送者）**：
```json
{"type":"board_gomoku_chat_message","data":{"msg":"好棋！","from":1,"time":1730000000}}
```

| 字段 | 说明 |
|------|------|
| `from` | `1`=黑棋方，`2`=白棋方 |
| `time` | Unix 秒级时间戳 |

---

#### share_invite（分享邀请到聊天室）

**方向**：C→S

```json
{"type":"board_gomoku_share_invite"}
```

**说明**：向大厅聊天室广播一条 `board_gomoku_invite` 邀请卡片（受禁言与发言频率限制）。

**响应**：
```json
{"type":"board_gomoku_invite_result","success":true,"message":"对局邀请已发送到聊天室"}
```

| message 文案（`success:false`） | 触发场景 |
|---------------------------------|----------|
| `请先创建房间` | 无房间 |
| `房间不存在或已结束` | 房间已销毁 |
| `身份验证失败` | 未完成 join |
| `聊天室暂不可用` | 聊天室服务暂不可用 |
| `你已被禁言，剩余 N 分钟` / `操作太频繁，请等待 N 秒` | 发言限制 |

---

#### open_lobby_chat / close_lobby_chat（等待页聊天大厅）

**方向**：C→S

```json
{"type":"board_gomoku_open_lobby_chat"}
```

```json
{"type":"board_gomoku_close_lobby_chat"}
```

**说明**：等待对手期间复用同一条连接挂载聊天室（发送的 `lobby_*` 消息由路由层按前缀转给聊天室）。

**响应**：
```json
{"type":"board_gomoku_lobby_chat_result","success":true,"message":""}
```

失败时 `message` 为 `请先完成身份验证` / `聊天大厅暂不可用` / `进入聊天大厅失败`。

---

#### error（错误）

**方向**：S→C

```json
{"type":"board_gomoku_error","data":"错误描述"}
```

---

#### opponent_disconnected（对手断线）

**方向**：S→C

对局者断线时，对手收到：
```json
{"type":"board_gomoku_opponent_disconnected","data":{"msg":"对手已断开连接，对局结束。"}}
```
观战者收到：
```json
{"type":"board_gomoku_opponent_disconnected","data":{"msg":"对局者已离开，对局结束。"}}
```

### 3.2 五子棋专属动作

#### place_piece（落子）

**方向**：C→S

```json
{"type":"board_gomoku_place_piece","r":7,"c":7}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `r` | int | 是 | 行坐标（0-based） |
| `c` | int | 是 | 列坐标（0-based） |

**广播（双方+观战者）**：
```json
{
  "type": "board_gomoku_piece_placed",
  "data": {"r":7,"c":7,"color":1,"nextTurn":2}
}
```

#### game_over（游戏结束）

**方向**：S→C

```json
{
  "type": "board_gomoku_game_over",
  "data": {
    "winner": 1,
    "reason": "win",
    "winPath": [[3,3],[4,4],[5,5],[6,6],[7,7]]
  }
}
```

| 字段 | 说明 |
|------|------|
| `winner` | `1`=黑棋胜，`2`=白棋胜，`0`=平局 |
| `reason` | `"win"`（五连）、`"draw"`（棋盘下满平局）、`"认输"`、`"超时"` |
| `winPath` | 获胜的 5 个棋子坐标（非 `win` 时为空数组） |

### 3.3 断线处理

- 对局中断线 → 断线方判负，对手与观战者收到 `board_gomoku_opponent_disconnected`，房间删除，双方战绩异步落库
- 观战者断线 → 静默移除，不影响对局
- 对局已结束断线 → 仅清理连接绑定

---

---

## 4. 围棋（`board_go_` 前缀）

对局外壳与五子棋完全一致（见 3.1 节棋类公共动作），将消息前缀替换为 `board_go_` 即可：`board_go_join` / `board_go_create_room` / `board_go_join_room` / `board_go_cancel_wait` / `board_go_surrender` / `board_go_timeout` / `board_go_request_rematch` / `board_go_chat_message` / `board_go_share_invite` / `board_go_open_lobby_chat` / `board_go_close_lobby_chat` / `board_go_error` / `board_go_opponent_disconnected`（邀请卡片 `card` 为 `board_go_invite`，`msg_type` 为 `card.invite.board.go`）。

差异点：

- 棋盘规格仅支持 **9 / 13 / 19**（默认 19）
- 采用中国规则数子法，贴目 **7.5**（`komi`），故不存在和棋
- 落子一律以服务端为准（客户端不做乐观渲染，等待 `board_go_stone_placed` 回传完整盘面）
- 终局后支持「续弈」

### 4.1 开局附加字段

`board_go_game_start` 在公共字段基础上附加 `komi`：

```json
{
  "type": "board_go_game_start",
  "data": {
    "roomId": "ABCDE",
    "settings": {"boardSize":19,"firstMove":"host"},
    "currentTurn": 1,
    "komi": 7.5,
    "myColor": 1,
    "player_id": "player_xxx",
    "opponent": {"nickname":"小红","player_id":"player_yyy"}
  }
}
```

### 4.2 围棋专属动作

#### place_stone（落子）

**方向**：C→S

```json
{"type":"board_go_place_stone","r":3,"c":3}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `r` | int | 是 | 行坐标（0-based） |
| `c` | int | 是 | 列坐标（0-based） |

**广播（双方+观战者）**：
```json
{
  "type": "board_go_stone_placed",
  "data": {
    "r": 3,
    "c": 3,
    "color": 1,
    "captured": 0,
    "nextTurn": 2,
    "board": [[0,0,...],[0,0,...]],
    "captures": {"1":0,"2":0},
    "koHash": "",
    "passes": 0,
    "moveNumber": 1
  }
}
```

| 字段 | 说明 |
|------|------|
| `captured` | 本手提子数 |
| `board` | 完整盘面（`0`=空，`1`=黑，`2`=白） |
| `captures` | 双方累计提子数 |
| `koHash` | 打劫盘面哈希 |
| `moveNumber` | 手数 |

**非法手仅回给本人**（客户端据此提示，盘面保持服务端权威）：
```json
{"type":"board_go_move_rejected","data":{"r":3,"c":3,"reason":"禁止自杀"}}
```

| reason 文案 | 触发场景 |
|-------------|----------|
| `坐标超出棋盘` | 坐标越界 |
| `该交叉点已有棋子` | 目标点已有子 |
| `禁止自杀` | 落子后自身无气 |
| `打劫：不能立即回提` | 违反打劫规则 |

#### pass（虚手）

**方向**：C→S

```json
{"type":"board_go_pass"}
```

**广播**：
```json
{
  "type": "board_go_passed",
  "data": {"color":1,"nextTurn":2,"passes":1,"board":[...],"captures":{...},"moveNumber":2}
}
```

**说明**：连续两次虚手即终局数子。

#### request_resume（续弈）

**方向**：C→S

```json
{"type":"board_go_request_resume"}
```

**说明**：终局（`canResume=true`）后，双方各确认一次可回到终局前盘面继续收束死子。

对方收到：
```json
{"type":"board_go_resume_requested","data":{"msg":"对方请求续弈，点击「续弈」继续收束棋局。"}}
```
双方都确认后广播：
```json
{
  "type": "board_go_resumed",
  "data": {
    "roomId": "ABCDE",
    "settings": {...},
    "board": [...],
    "currentTurn": 1,
    "captures": {...},
    "passes": 0,
    "lastMove": null,
    "moveNumber": 42,
    "komi": 7.5
  }
}
```

### 4.3 游戏结束

**方向**：S→C

```json
{
  "type": "board_go_game_over",
  "data": {
    "winner": 1,
    "reason": "数子",
    "score": {
      "black": 55,
      "white": 48.5,
      "black_stones": 40,
      "white_stones": 35,
      "black_territory": 15,
      "white_territory": 13.5,
      "neutral": 0,
      "komi": 7.5,
      "winner": 1,
      "owner": "black"
    },
    "canResume": true
  }
}
```

| 字段 | 说明 |
|------|------|
| `winner` | `1`=黑胜，`2`=白胜 |
| `reason` | `"数子"`（两次虚手）、`"认输"`、`"超时"` |
| `score` | 数子结果；认输/超时时为 `null` |
| `canResume` | 是否可续弈（仅数子终局为 `true`） |

---

---

## 5. 海龟汤（`soup_` 前缀）

海龟汤（真人房）为多人推理玩法：出题人（房主）持有汤底，猜题人提问，出题人判定。房间状态：`lobby`（大厅）→ `picking`（选题）→ `playing`（对局）→ `revealed`（结算）。

**防作弊**：汤底（`truth`/`key_points`/`hints`）仅下发给房主（出题人）与结算揭示时；猜题人端永远拿不到。

BOT 身份由网关鉴权确定，海龟汤消息不需要也不应传 `player_token`、`fp`、`nickname`。

### 5.1 身份与大厅

#### soup_lobby（进入大厅并拉取房间列表）

**方向**：C→S

```json
{"type": "soup_lobby"}
```

**响应**：
```json
{"type":"soup_joined","data":{"player_id":"player_xxx","nickname":"小明"}}
{"type":"soup_room_list","rooms":[...]}
```

### 5.2 房间消息

#### soup_create（创建房间）

**方向**：C→S

```json
{
  "type": "soup_create",
  "room_name": "我的汤面房",
  "source": "public",
  "puzzle_id": 0
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `room_name` | string | 否 | 房间名（最多 24 字符），缺省为「昵称 的汤面房」 |
| `source` | string | 否 | 题目来源（如 `public`/`random`），配合 `puzzle_id` 可建房即选题 |
| `puzzle_id` | int | 否 | 指定题目 ID |

**响应**：
```json
{"type":"soup_room_created","room_id":"ABCDEF"}
```

**错误**（`soup_error`）：`你已在一个房间中`。

#### soup_join_room（加入房间）

**方向**：C→S

```json
{"type":"soup_join_room","room_id":"ABCDEF"}
```

**响应**：
```json
{"type":"soup_system","text":"已加入房间「我的汤面房」，等待出题人开始"}
```
同时广播 `soup_room` 房间快照。

**错误**（`soup_error`）：

| message 文案 | 触发场景 |
|--------------|----------|
| `你已在一个房间中` | 重复加入 |
| `房间不存在或已解散` | 房间码无效 |
| `对局已开始，无法加入` | 房间处于 playing/revealed |
| `房间已满` | 人数达到房间上限（默认 6 人） |

#### soup_pick（出题人选题）

**方向**：C→S

```json
{"type":"soup_pick","source":"random","puzzle_id":0}
```

**错误**：`只有出题人可以选题`、`对局进行中，无法更换题目`。

#### soup_ready（出题人开始）

**方向**：C→S

```json
{"type":"soup_ready"}
```

**错误**：`只有出题人可以开始`、`请先选择一道汤面`、`至少需要 N 人才能开始`（默认 2 人）。

开始后按视角广播 `soup_room` 与 `soup_round`。

#### soup_leave（离开房间）

**方向**：C→S

```json
{"type":"soup_leave"}
```

**响应**：
```json
{"type":"soup_left"}
```

**说明**：房主离开 → 解散房间并通知所有成员（`房主已解散房间`）；猜题人离开 → 广播 `soup_system`「X 离开了房间」。

### 5.3 对局消息

#### soup_ask（猜题人提问）

**方向**：C→S

```json
{"type":"soup_ask","text":"他是意外死亡的吗？"}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `text` | string | 是 | 问题内容，最多 200 字符 |

**广播**：
```json
{
  "type": "soup_question",
  "question_id": 1,
  "text": "他是意外死亡的吗？",
  "nickname": "小明",
  "kind": "ask",
  "index": 1,
  "question": "他是意外死亡的吗？",
  "verdict": null
}
```

**错误**：`当前不在对局中`、`出题人不能提问`、`本题提问已达上限，请提交汤底或放弃`（默认 30 条）、`提问太快了，请稍候`（默认间隔 3 秒）、`提问内容不能为空`。

#### soup_ai_suggest（出题人请求 AI 判定建议）

**方向**：C→S

```json
{"type":"soup_ai_suggest","question_id":1}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `question_id` | int | 否 | 指定问题 ID，缺省取最后一条未判定问题 |

**响应**：
```json
{"type":"soup_ai_suggested","question_id":1,"verdict":"yes","reason":"符合汤面事实"}
```

**错误**：`只有出题人可以请求 AI 建议`、`AI 建议已关闭`、`当前不在对局中`、`没有待判定的提问`、`AI 暂时无法给出建议，请手动判定`。

#### soup_answer（出题人判定）

**方向**：C→S

```json
{"type":"soup_answer","question_id":1,"verdict":"yes","reason":"符合"}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `question_id` | int | 是 | 目标问题 ID |
| `verdict` | string | 是 | `yes` / `no` / `unrelated` / `close` / `correct`（`correct` 仅用于猜底命中） |
| `reason` | string | 否 | 判定理由，最多 60 字符 |

**广播**：
```json
{"type":"soup_verdict","question_id":1,"question":"他是意外死亡的吗？","verdict":"yes","reason":"符合"}
```

若为猜底（`kind="guess"`），额外广播：
```json
{"type":"soup_guess_result","question_id":2,"correct":true,"nickname":"小明"}
```
命中（`correct`）即结算揭示。

**错误**：`只有出题人可以判定`、`当前不在对局中`、`无效的判定`、`提问不存在`、`「命中」只能用于汤底猜测`。

#### soup_guess（猜题人猜底）

**方向**：C→S

```json
{"type":"soup_guess","text":"他其实没有死"}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `text` | string | 是 | 汤底猜测内容，最多 300 字符 |

**错误**：`出题人不能猜底`、`当前不在对局中`、`汤底内容不能为空`。

#### soup_giveup（出题人揭示汤底）

**方向**：C→S

```json
{"type":"soup_giveup"}
```

**错误**：`只有出题人可以揭示汤底`、`当前不在对局中`。

#### soup_hint（出题人给提示）

**方向**：C→S

```json
{"type":"soup_hint"}
```

**广播**：
```json
{"type":"soup_hint","index":1,"text":"提示内容","total":3}
```

**错误**：`只有出题人可以给出提示`、`当前不在对局中`、`没有更多提示了`（默认 3 条）。

#### soup_next（出题人开始下一题）

**方向**：C→S

```json
{"type":"soup_next"}
```

**说明**：仅结算状态可用；重置房间到 `picking`，广播 `soup_room` 与 `soup_system`「请出题人选择下一题」。
**错误**：`只有出题人可以开始下一题`、`当前对局尚未结算`。

### 5.4 服务器推送

#### soup_room（房间快照，按视角裁剪）

```json
{
  "type": "soup_room",
  "data": {
    "id": "ABCDEF",
    "name": "我的汤面房",
    "state": "playing",
    "host_player_id": "player_xxx",
    "host_nickname": "小明",
    "max_players": 6,
    "max_questions": 30,
    "max_hints": 3,
    "ai_assist": true,
    "your_role": "guesser",
    "is_host": false,
    "members": [
      {"player_id":"player_xxx","nickname":"小明","role":"host","is_host":true},
      {"player_id":"player_yyy","nickname":"小红","role":"guesser","is_host":false}
    ],
    "puzzle": {"id":1,"title":"...","surface":"...","difficulty":1,"tags":"..."},
    "hints_revealed": 0,
    "questions": [
      {"id":1,"text":"...","nickname":"小红","kind":"ask","verdict":"yes","reason":"","ai":null}
    ]
  }
}
```

| 说明 |
|------|
| `puzzle` 对猜题人只含 `id/title/surface/difficulty/tags`；对房主额外含 `truth/key_points/hints` |
| `questions[].ai` 仅房主可见（`soup_ai_suggest` 结果） |
| `your_role`：`host` / `guesser` |

#### soup_round（开局汤面）

```json
{
  "type": "soup_round",
  "title": "...",
  "surface": "...",
  "difficulty": 1,
  "tags": "...",
  "host_nickname": "小明",
  "max_questions": 30,
  "max_hints": 3
}
```

房主额外收到 `truth`、`key_points`、`hints`。

#### soup_won（命中公告）

```json
{"type":"soup_won","nickname":"小红","solution":"汤底全文"}
```

#### soup_over（结算）

```json
{
  "type": "soup_over",
  "solution": "汤底全文",
  "key_points": ["..."],
  "hints": ["..."],
  "winner": "小红",
  "questions_used": 8,
  "hints_used": 1,
  "duration": 240
}
```

| 字段 | 说明 |
|------|------|
| `winner` | 命中者昵称；无人命中时为空字符串（房主胜） |
| `duration` | 对局时长（秒） |

#### soup_system / soup_error

```json
{"type":"soup_system","text":"..."}
{"type":"soup_error","message":"..."}
```

---

---

## 6. 2048（`2048_` 前缀）

棋盘、随机方块、合并与加分全部在服务端演进，客户端只发送方向（`0`=上、`1`=右、`2`=下、`3`=左）；分数由服务端计算。BOT 身份由网关鉴权确定，2048 消息不需要也不应传 `player_token`、`guest_id`。

### 客户端 → 服务端

| type | 参数 | 说明 |
|------|------|------|
| `2048_start` | — | 开局；同一连接重新开局的旧局作废 |
| `2048_resume` | `game_id`、`resume_token` | 断线 / 换连接续局；`resume_token` 由开局下发，对局按 fd 绑定，旧连接被解除 |
| `2048_move` | `game_id`、`seq`、`dir` | 落子；`seq` 必须严格从 1 递增，重复 / 回退的 `seq` 走幂等回放，跳号返回错误 |
| `2048_abandon` | `game_id` | 放弃本局（不产生成绩，无响应） |

**计量与防刷**（服务端强制）：

- 单局 10 秒窗口内落子超过 200 次 → 判为脚本，本局不计成绩
- 步数达到上限 → 强制结束
- 单账号最多保留 3 个未结束对局；单局空闲 1800 秒回收
- `2048_move` 只接受整数 `seq` / `dir`，非法参数返回 `2048_error: 非法的操作参数`

### 服务端 → 客户端

| type | 参数 | 说明 |
|------|------|------|
| `2048_started` | `game_id`、`resume_token`、`board`、`score`、`moves`、`max_tile`、`seq`、`record`、`resumed`、`over`、`notice` | 开局 / 续局状态快照；`record=true` 表示成绩计入账号 |
| `2048_state` | `game_id`、`seq`、`board`、`score`、`gained`、`moves`、`max_tile`、`moved`、`spawned`、`over` | 每次落子后的权威状态；幂等重发额外带 `replayed: true` |
| `2048_finished` | `game_id`、`score`、`max_tile`、`moves`、`recorded`、`reason?` | 结算；`recorded=true` 表示成绩已写入账号；被判无效的局 `reason` 非空且不落库 |
| `2048_error` | `message` | 本模块错误（统一前缀 `2048_`） |

### 成绩裁定

- 成绩只由服务端计算，客户端不上报任何分数

---

## 7. BOT 默认表情（HTTP）

`GET /api/v1/bots/{player_id}/stickers`

BOT 专用接口，请求头：

```text
Authorization: Bearer <bot_key>
```

`player_id` 为 BOT 的玩家 ID（在网站「账号中心 → BOT」查看），必须与 `bot_key` 所属 BOT 一致且状态为启用，否则返回 HTTP 401：

```json
{
  "success": false,
  "error": "鉴权失败：玩家ID或KEY不正确"
}
```

成功仅返回**默认表情**列表：

```json
{
  "success": true,
  "data": {
    "stickers": [
      {
        "id": "st_001",
        "name": "鼓掌",
        "url": "https://img.example.com/sticker/st_001.gif",
        "created_at": 1770257000,
        "source": "default"
      }
    ]
  }
}
```

> 自定义表情需要通过 [`get_stickers`](#通用消息类型) 在 WebSocket 聊天室通道获取。

---

## 8. BOT 网关（WebSocket）

**WebSocket 路径**：`/bot`  
**消息路由**：按 `type` 前缀分发（见 8.3）

Bot Gateway 是开放给第三方 BOT 客户端的 WebSocket 网关。BOT 以独立身份接入，既可以进入公共聊天室，也可以直接参与图灵测试 1v1、五子棋、围棋、海龟汤、2048 等玩法。BOT 连接建立后需要先鉴权，鉴权成功后自动加入聊天室。

### 8.1 鉴权流程

```
客户端 → 服务端: 连接 /bot
服务端 → 客户端: {"type":"bot_wait_auth"}
客户端 → 服务端: {
  "type":"bot_auth",
  "player_id":"xx",
  "key":"xx",
  "modes":["lobby","turing","gomoku","go"],   // 可选
  "autonomous":true                            // 可选
}
服务端 → 客户端: {
  "type":"bot_auth_ok",
  "nickname":"xx",
  "modes":["lobby","turing","gomoku","go"],
  "autonomous":true
}
             或 {"type":"bot_error","message":"..."}
```

**步骤说明**：

1. 客户端连接 `ws://host/bot/`
2. 服务端返回 `{"type":"bot_wait_auth"}`，等待鉴权
3. 客户端发送鉴权消息 `bot_auth`，可同时声明 `modes` / `autonomous`
4. 服务端校验 `player_id` + `key` 是否正确且 BOT 状态为启用
5. 鉴权成功 → 自动以 BOT 身份加入聊天室 + 返回 `bot_auth_ok`（含能力信息）
6. 鉴权失败 → 返回 `bot_error` 并关闭连接

> 未鉴权时仅接受 `bot_auth`，其它消息一律返回 `{"type":"bot_error","message":"请先发送鉴权消息 bot_auth"}` 并关闭连接。

### 8.2 消息协议

#### bot_auth（鉴权）

**方向**：C→S

```json
{
  "type": "bot_auth",
  "player_id": "玩家ID",
  "key": "bot_key",
  "modes": ["lobby", "turing", "gomoku", "go"],
  "autonomous": true
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `player_id` | string | 是 | BOT 的玩家 ID（在网站「账号中心 → BOT」查看） |
| `key` | string | 是 | BOT 鉴权密钥 bot_key（同上） |
| `modes` | string[] | 否 | 可参与玩法的标识列表，缺省 `["lobby"]`；随机补位当前仅 `turing` 生效 |
| `autonomous` | boolean | 否 | 是否接受服务器随机邀请补位，默认 `false` |

#### bot_auth_ok（鉴权成功）

**方向**：S→C

```json
{
  "type": "bot_auth_ok",
  "nickname": "我的机器人",
  "modes": ["lobby", "turing"],
  "autonomous": true
}
```

| 字段 | 说明 |
|------|------|
| `nickname` | BOT 在聊天室 / 对局中的昵称 |
| `modes` | 服务端实际登记的可参与玩法 |
| `autonomous` | 服务端实际登记的随机补位开关 |

#### bot_wait_auth（等待鉴权）

**方向**：S→C

```json
{"type": "bot_wait_auth"}
```

#### bot_error（鉴权失败 / 参数错误）

**方向**：S→C

```json
{"type": "bot_error", "message": "BOT 鉴权失败：玩家ID或KEY不正确"}
```

#### bot_ping / bot_pong（心跳）

**方向**：C→S → S→C

```json
{"type": "bot_ping"}
```

**响应**：
```json
{"type": "bot_pong"}
```

**说明**：BOT 客户端应每 30 秒发送一次 `bot_ping` 保持连接；发送 `ping` 也会得到同样的 `bot_pong` 回复。

#### bot_ready（更新能力）

**方向**：C→S

鉴权后动态调整可参与玩法 / 是否接受服务器调度，无需重连。字段不传则沿用当前值。

```json
{
  "type": "bot_ready",
  "modes": ["turing", "gomoku"],
  "autonomous": true
}
```

**响应**：

```json
{"type": "bot_ready_ok", "modes": ["turing", "gomoku"], "autonomous": true}
```

#### bot_match_invite（补位邀请）

**方向**：S→C

服务器在真人匹配超时、且该 BOT 处于空闲状态时下发。

```json
{
  "type": "bot_match_invite",
  "invite_id": "a1b2c3d4",
  "mode": "turing",
  "duration": 600,
  "opponent_name": "玩家昵称",
  "timeout_ms": 3000
}
```

| 字段 | 说明 |
|------|------|
| `invite_id` | 本次邀请 ID，回复时必须带回 |
| `mode` | 玩法标识，当前为 `turing` |
| `duration` | 对局时长（秒），300 / 600 |
| `opponent_name` | 发起匹配的真人昵称 |
| `timeout_ms` | 确认超时，超时视为拒绝 |

#### bot_match_accept / bot_match_decline（补位回复）

**方向**：C→S

```json
{"type": "bot_match_accept",  "invite_id": "a1b2c3d4"}
{"type": "bot_match_decline", "invite_id": "a1b2c3d4"}
```

**说明**：收到邀请后应始终回复 accept 或 decline；拒绝或超时后服务器会回退内置 AI。

### 8.3 鉴权后的消息路由

鉴权成功后 BOT 自动加入聊天室。之后同一个连接上的消息由服务端按 `type` 前缀分发到对应玩法，不再局限于聊天室：

| 前缀 | 玩法 | 示例消息 |
|------|------|----------|
| `lobby_` | 公共聊天室 | `lobby_chat` |
| `board_gomoku_` | 五子棋 | `board_gomoku_join` |
| `board_go_` | 围棋 | `board_go_join` |
| `soup_` | 海龟汤 | `soup_join_room` |
| `2048_` | 2048 | `2048_start` |
| 无前缀 | 图灵测试 1v1 | `join` / `message` / `judge` |
| `bot_` | 网关控制 | `bot_ready` |

**注意**：

- BOT 无需发送 `lobby_join`，服务端在鉴权成功后已自动调用；重复发送会被忽略。
- 消息字段与第 1–6 节玩法协议一致；BOT 身份由鉴权确定，消息里的 `nickname` / `player_token` 会被忽略。
- 聊天室广播消息中 `is_bot` 为 `true`，其他客户端据此识别 BOT 消息。
- BOT 对局不计入真人战绩与榜单（见 8.6）。

### 8.4 玩法接入

#### 图灵测试 1v1（无前缀）

```json
// 1. 加入匹配（duration 仅支持 300 / 600）
C→S {"type":"join","duration":600}

// 2. 匹配成功
S→C {"type":"matched","session_id":"...","opponent_name":"对方","duration":600}

// 3. 对局中收发消息
C→S {"type":"message","text":"你好"}
S→C {"type":"message","from":"op","text":"..."}

// 4. 提交判定：human=猜对方是真人，ai=猜对方是 AI
C→S {"type":"judge","guess":"human"}
```

昵称由 BOT 资料决定，`join` 中的 `nickname` 会被忽略。BOT 能否与真人匹配取决于当前队列；服务器也会在真人超时时主动邀请（见 8.5）。

#### 五子棋 / 围棋（board_*）

```json
// 1. 声明身份（必须最先发送）
C→S {"type":"board_gomoku_join"}
S→C {"type":"board_gomoku_joined"}

// 2. 建房等待，或加入已有房间
C→S {"type":"board_gomoku_create_room"}
S→C {"type":"board_gomoku_room_created","room_id":"..."}
C→S {"type":"board_gomoku_join_room","room_id":"..."}

// 3. 落子 / 认输
C→S {"type":"board_gomoku_place_piece","r":7,"c":7}
C→S {"type":"board_gomoku_surrender"}

// 围棋：
// board_go_join / board_go_create_room / board_go_join_room
// board_go_place_stone {"r":..,"c":..} / board_go_pass / board_go_surrender
```

#### 海龟汤 / 2048（前缀玩法）

```json
// 海龟汤
C→S {"type":"soup_create"}
C→S {"type":"soup_join_room","room_id":"..."}
C→S {"type":"soup_ask","text":"..."}
C→S {"type":"soup_guess","text":"..."}

// 2048
C→S {"type":"2048_start"}
```

这些玩法的字段与第 1–6 节玩法协议一致；BOT 以自身的 BOT 账户身份落座。

### 8.5 服务器随机补位

BOT 可以主动加入玩法，也可以把空闲状态交给服务器调度。鉴权时声明 `"modes":["turing"]` 与 `"autonomous":true` 后，当真人匹配超时，服务器会从在线池随机挑选一名空闲 BOT 发出补位邀请。

1. BOT 连接 `/bot/` 并完成 `bot_auth`，声明 `modes` 与 `autonomous`
2. 真人匹配超时（默认 10 秒）仍未匹配到其他真人
3. 服务器随机选一名空闲 BOT，下发 `bot_match_invite`，等待 `3s`
4. BOT 回复 `bot_match_accept` → 双方进入对局；`bot_match_decline` 或超时 → 回退内置 AI
5. 对局期间该 BOT 自动标记为忙碌，结束后恢复空闲

```json
// 服务器 → BOT
{
  "type": "bot_match_invite",
  "invite_id": "a1b2c3d4",
  "mode": "turing",
  "duration": 600,
  "opponent_name": "玩家昵称",
  "timeout_ms": 3000
}

// BOT → 服务器
{"type": "bot_match_accept",  "invite_id": "a1b2c3d4"}

// 动态调整能力（无需重连）
{"type": "bot_ready", "modes": ["turing"], "autonomous": false}
```

> 当前服务器随机补位用于 **图灵测试 1v1**；棋类首版由 BOT 主动响应聊天室的房间广播并 `join_room`。

### 8.6 战绩与身份

- BOT 使用独立的 BOT 账户身份，不占用你的玩家账号。
- BOT 参与图灵测试时，对局记录中的 `truth` 固定为 `ai`，不会伪装成真人。
- BOT 的 1v1 战绩与棋类战绩不写入真人战绩 / 榜单；真人对手仍正常记录。

---

---
