# 樱花课程表 · 同步后端

可选的云同步服务，部署在 Cloudflare Workers + D1 上。**服务端只保存哈希和密文**，
它既没有密码，也没有解密课表用的钥匙。

## 为什么这样设计

免费版 Worker 每个请求只有 10 ms CPU，做不了 PBKDF2 这种重活；把派生放到客户端后，
顺手得到了端到端加密：

```
密码 ──PBKDF2-SHA256(10万次, salt)──▶ 64 字节
                                       ├─ authKey(32) ──SHA-256──▶ verifier（发给服务端）
                                       └─ encKey (32)  ───────────▶ 只留在本机，AES-GCM 加密课表

恢复码 ──SHA-256──▶ recoveryKey ──AES-GCM──▶ keyWrap(encKey)（存服务端，只有恢复码能解）
```

数据库泄露 → 只能拿到 verifier 和密文，解不开课表。
忘记密码 → 用恢复码解出 `encKey`，把数据救回来并换新密码。

## 部署

```bash
npm i -g wrangler
wrangler login
wrangler d1 create sakura-sync          # 把返回的 database_id 填进 wrangler.toml
wrangler d1 execute sakura-sync --file=./schema.sql --remote
wrangler deploy
```

部署完会得到一个 `https://sakura-sync.<你的子域>.workers.dev` 地址，
填到 App 的「设置 → 账号与同步 → 服务器地址」即可。

### 绑定自定义域名（建议）

`*.workers.dev` 在国内部分网络访问不稳定。Cloudflare 控制台 →
Workers → sakura-sync → Settings → Domains & Routes → Add custom domain。
DNS 也托管在 Cloudflare 时证书会自动签发，不额外花钱。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/health` | 健康检查 |
| GET | `/auth/salt?name=` | 取派生用盐（不存在的用户也返回随机盐，防枚举） |
| POST | `/auth/register` | `{name, verifier, salt, recovery, keyWrap}` |
| POST | `/auth/login` | `{name, verifier}` → `{token, expiresAt}` |
| POST | `/auth/logout` | 注销当前令牌 |
| POST | `/auth/recover` | `{name, recovery}` → `{keyWrap, rev, blob}`（只读，不改状态） |
| POST | `/auth/recover/commit` | 新凭据 + 重新加密后的密文 |
| GET | `/v1/backup` | 取密文与版本号 |
| PUT | `/v1/backup` | `{baseRev, blob}`；版本不匹配返回 409 |
| DELETE | `/v1/account` | 删账号、备份、会话（需带 verifier 确认） |

约定：

- 认证用 `Authorization: Bearer <token>`，令牌 7 天过期，服务端只存它的 SHA-256。
- 备份上限 256 KB（一张课表的加密结果通常几 KB）。
- 限流：按 IP 与用户名分别计数，登录/恢复 8 次/15 分钟。
- CORS 放开 `*`：认证靠 Bearer 头、不用 Cookie，所以没有凭证泄露风险。

## 成本

免费额度：10 万请求/天、D1 5 GB、每天 500 万行读 / 10 万行写。
按每人每天 30 次请求、单份备份 100 KB 估算，够几千日活、理论存储上限几万用户。

## 本地联调

不需要 wrangler 也能跑：

```bash
node tools/dev-sync-server.js        # http://127.0.0.1:8787，Node 22.5+
```

它加载真实的 Worker 代码，用 Node 内置 SQLite 模拟 D1，数据只在内存里，
进程退出即清空。

## 数据与隐私

- 只存：用户名、`verifier`、`salt`、`recovery`（恢复码哈希）、`keyWrap`、密文、会话哈希。
- 不存：密码、明文课表、邮箱、手机号、设备标识、IP（IP 只用于内存计数，不落库）。
- 注销即删除：用户点「注销并删除云端数据」后，上面所有行一起删掉。

部署者（也就是你）承担这些数据的安全与删除责任，README 里应当写清楚。
