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

游戏生产模块还需要配置 `GAME_REGISTRY_TOKEN`。每台制作电脑使用稳定的 `GAME_FACTORY_DEVICE_ID` 和 `GAME_FACTORY_AGENT_ID`，通过 `X-Game-Registry-Token` 调用认领接口。认领锁写入现有 D1 的 `game_registry` 表，飞书复用 `FEISHU_SELECTION_WEBHOOK_URL` 发送认领通知；飞书不可用时不阻塞认领。

本地变量参考 `.env.example`，不得在 README、报告、资料包、日志或提交记录中填写真实密钥。

## 相关规范

- `../docs/05-选品网站产品与数据规格.md`
- `../docs/11-统一网站总控边界与资料包说明.md`
- `../docs/12-联网大模型现查研究协议与运行产物规范.md`
- `../docs/13-飞书选品报告发布规范.md`
- `../docs/14-产品形态与参考对象分类规范.md`
