# APP 选品驾驶舱

统一保存并按时间展示三条路线的选品报告、选品总表、工作台资料包与开发排期。

## 线上环境

- 正式地址：<https://app-selection-hub.xiaojie-april.chatgpt.site>
- 托管平台：ChatGPT / Codex Sites
- 数据存储：Sites 管理的 D1
- 访问模式：`public`
- 阅读权限：无需登录 ChatGPT，任何拿到链接的人都可以浏览

公开访问仅用于阅读。报告入库、飞书推送和其他会改变外部状态的操作仍需服务端校验，不得把凭证放进前端。

## 当前页面

- `/`：驾驶舱与最新一期概览
- `/reports`：历史选品报告
- `/reports/[id]`：单份报告详情
- `/candidates`：跨报告选品总表与筛选
- `/packages`：生产资料包
- `/schedule`：开发排期
- `/ingest`：报告入库
- `/production`：游戏生产总览
- `/game-registry`：入选手机游戏认领表与项目台账
- `/knowledge`：游戏制作、验收和上架知识入口
- `/api/reports`：报告读取与写入接口
- `/api/game-registry`：游戏认领和状态更新接口
- `/api/selection-requests`：登录用户创建/查看选品任务；Worker 专用领取和回写接口受 `SELECTION_WORKER_TOKEN` 保护

## 数据与发布原则

- 同一个网站持续新增报告，不为每次运行创建新站点。
- D1 中的报告不可静默覆盖；修订使用新的报告版本。
- 网站不重算三条路线的评分和排名。
- 公开内容必须经过清理，不得包含 Webhook、Token、Cookie、供应商密钥、付费数据原件、个人隐私或本机绝对路径。
- 允许公开的资料包才可以生成线上下载地址。

## 本地开发

要求 Node.js `>=22.13.0`。

```bash
npm install
npm run dev
npm run build
```

常用命令：

- `npm run dev`：启动本地开发环境
- `npm run build`：验证生产构建
- `npm test`：运行项目测试
- `npm run db:generate`：数据库结构变化后生成 D1 migration

## 配置

`.openai/hosting.json` 只保存 Sites 项目标识和逻辑 D1/R2 绑定。Webhook 与其他运行密钥通过 Sites 环境变量管理，不进入 Git。

游戏生产模块还需要配置每台电脑独立的 `GAME_REGISTRY_TOKENS_JSON`，例如 `{"pc-01":"每台电脑自己的Token","pc-02":"另一台电脑自己的Token"}`；旧的单一 `GAME_REGISTRY_TOKEN` 仅作为迁移期间的兼容回退。制作电脑使用 `X-Game-Registry-Token` 调用认领和进度接口，服务端会按 `device_id` 校验对应 Token；人工检查使用 `X-Game-Human-Review-Token` 放行、退回或放弃；Muse 使用 `X-Game-Publishing-Token` 回写“已提交上架 / 已发布”。任何 Token 都不能越过其他角色的状态权限。认领锁写入现有 D1 的 `game_registry` 表，阶段和 checkpoint 也会同步到网页。飞书复用 `FEISHU_SELECTION_WEBHOOK_URL` 发送认领通知；飞书不可用时不阻塞认领。

需要执行选品写入、启动选品任务或查看任务队列的 ChatGPT 账号，还必须配置服务端变量 `SELECTION_OPERATOR_EMAILS`，填写允许操作的邮箱，多个邮箱用逗号分隔。未配置时默认拒绝操作权限；报告、候选和游戏生产台的只读页面仍保持公开。

选品 Worker 还必须配置服务端密钥 `SELECTION_WORKER_TOKEN`。它只用于 Worker 的领取、报告入库和任务回写，不能放进浏览器代码；没有这个密钥，Worker 不得运行。

本地变量参考 `.env.example`，不得在 README、报告、资料包、日志或提交记录中填写真实密钥。

## 相关规范

- `../docs/05-选品网站产品与数据规格.md`
- `../docs/11-统一网站总控边界与资料包说明.md`
- `../docs/12-联网大模型现查研究协议与运行产物规范.md`
- `../docs/13-飞书选品报告发布规范.md`
- `../docs/14-产品形态与参考对象分类规范.md`
