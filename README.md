# 净界 CleanBoard

> 让每一次值日，都有据可循。
>
> 面向高校宿舍 / 教室 / 实验室的**值日签到与存证平台**。液态玻璃界面，手写签名 + 现场照片 + 服务端时间戳，一套代码覆盖 Android、iOS、Windows、macOS 与鸿蒙。

![登录页](docs/shots/01-login.png)

## 为什么做它

宿舍楼下那张纸质《值日签到表》，几乎每个学院都有：

- 表格太窄，值日人员一多就写不下；
- 字迹潦草、涂改严重，检查人员签名无法追溯；
- 纸质表贴在墙上，学院老师想汇总本周值日情况只能逐层跑；
- 有人代签、补签、漏签，缺少客观时间证据；
- 值日照片留在个人手机里，无法与某一次值日绑定。

**净界 CleanBoard** 把这张纸搬进手机和电脑：管理员建房间、发邀请码；值日同学提交姓名、手写签名、联系电话与打扫照片；系统自动加盖**服务端时间戳**；主理人逐条复核、要求整改；学院名单可导入并自动核对姓名学号；邀请码可设置有效期。所有记录按周、按月可查、可统计、可导出。

## 功能一览

| 模块 | 能力 |
| --- | --- |
| 身份 | 手机号 + 图形验证码 + 短信验证码登录；学号 / 姓名 / 学院资料；微信、QQ 绑定（OAuth 可插拔） |
| 房间 | 创建学院房间、场所类型（寝室 / 教室 / 实验室 / 办公室 / 公共区域）、6 位邀请码、有效期（1 / 7 / 30 天 / 永久）、成员管理、角色称谓自定义（主理人 / 值日官…） |
| 值日存证 | 值日日期时间、自动带入房间号、寝室长 / 值日人员 / 检查人员三类签名、每人手写签名、联系电话、最多 9 张现场照片、备注 |
| 复核闭环 | 主理人「通过 / 要求整改 + 整改意见」，记录状态可视化；整改后可重新提交 |
| 名单核对 | 导入 WPS / Excel 导出的 `.xlsx` 或 `.csv`，按学号比对姓名，标出「姓名不符 / 学号不在名单 / 未填学号」，并提示名单外签名 |
| 数据看板 | 本周提交、待复核、连续值日、累计存证、28 天热力图、值日之星、完成率环图 |
| 个人中心 | 资料编辑、主题切换（深色 / 浅色）、PWA 安装、微信 / QQ 绑定、退出登录 |
| 多端 | PWA：Android / iOS / Windows / macOS / 鸿蒙浏览器安装；同一 Wi-Fi 手机直接访问 |

## 界面

| 房间概览 | 值日表单 | 存证详情 |
| --- | --- | --- |
| ![概览](docs/shots/03-room.png) | ![表单](docs/shots/04-form.png) | ![详情](docs/shots/05-detail.png) |

| 名单核对 | 移动端 | 首页 |
| --- | --- | --- |
| ![名单](docs/shots/06-roster.png) | ![移动端](docs/shots/07-mobile.png) | ![首页](docs/shots/02-home.png) |

## 技术架构

```
┌──────────────────────────────────────────────────────────┐
│  客户端（同一套代码）                                      │
│  · 原生 ES Modules + 液态玻璃 CSS + SVG 图标               │
│  · PWA（manifest + Service Worker，可安装 / 离线壳）        │
│  · 签名板：Pointer Events + 压感 + 二次贝塞尔平滑 + 自动裁白 │
│  · 图片：Canvas 等比压缩（1600px / JPEG 0.82），最多 9 张    │
└───────────────────────────┬──────────────────────────────┘
                            │ JSON / Bearer Token
┌───────────────────────────▼──────────────────────────────┐
│  服务端  Node.js（零第三方依赖）                            │
│  · 原生 http 路由 / 静态资源 / gzip / 安全响应头            │
│  · 鉴权：HMAC-SHA256 无状态会话 + 短信验证码                │
│  · 人机验证：服务端生成 SVG 线段验证码，一次一用             │
│  · 名单解析：自研 ZIP + XML 解析 xlsx，另支持 CSV           │
│  · 存储：原子写 JSON 快照 + 媒体文件目录                    │
└──────────────────────────────────────────────────────────┘
```

### 为什么是「零依赖」

赛事答辩现场最怕 `npm install` 卡住、内网无法访问 registry、Node 版本不兼容。净界只依赖 Node.js 标准库：

- 不需要构建、不需要打包器、不需要数据库；
- 下载即运行，断网也能跑；
- 代码可读性高，评委可以逐行审阅；
- 数据层已隔离，生产环境可平滑替换为 SQLite / PostgreSQL（见 `docs/设计文档.md`）。

## 快速开始

**要求**：Node.js ≥ 18.17（推荐 20/22/24），无需 `npm install`。

```bash
# Windows：双击 启动.cmd
# 或命令行
node server/index.js
```

启动后：

- 本机：<http://localhost:8787>
- 手机：终端会打印局域网地址（如 `http://192.168.1.6:8787`），连同一 Wi-Fi 即可打开

### 生成演示数据

```bash
node server/seed.mjs --reset
```

会创建「数学与人工智能学院 · 301 寝室值日组」、5 位成员、7 条值日记录、12 人名单，并打印**一键登录链接**。

演示账号（验证码会直接显示在登录页，无需短信）：

| 角色 | 姓名 | 手机号 |
| --- | --- | --- |
| 主理人 | 王成 | 13900000001 |
| 值日官 | 罗宁 | 13800000002 |

### 测试

```bash
node tests/smoke.mjs
```

覆盖登录、图形验证码、建房间、邀请码、名单核对、签名提交、照片上限、越权访问、复核闭环等 **40 项断言**。

## 目录结构

```
CleanBoard/
├── server/
│   ├── index.js      # HTTP 服务、静态资源、媒体、安全头
│   ├── api.js        # 路由、鉴权、校验、统计、名单核对
│   ├── auth.js       # 验证码、HMAC 会话
│   ├── captcha.js    # 服务端图形人机验证
│   ├── roster.js     # 零依赖 xlsx / csv 解析
│   ├── store.js      # 原子 JSON 存储、媒体、领域查询
│   ├── util.js       # 校验、限流、时间、ID
│   └── seed.mjs      # 演示数据
├── web/
│   ├── index.html    # 应用外壳 + SVG 图标精灵
│   ├── css/          # base / glass / views 三层设计系统
│   ├── js/           # core / layout / signature / photo / views
│   ├── assets/       # PWA 图标
│   ├── manifest.webmanifest
│   └── sw.js
├── tools/            # 图标生成、演示素材、无头截图
├── tests/smoke.mjs
├── docs/             # 设计文档、答辩脚本、截图
├── data/             # 运行时数据（git 忽略）
└── 启动.cmd / start.sh
```

## 安全设计

- **人机验证**：发送短信前必须通过服务端图形验证码，一次一用、3 分钟过期、最多 4 次尝试。
- **登录防爆破**：同一手机号 60 秒内只能发一次验证码，单手机号 5 次错误锁定；IP 级限流（验证码 40 次/小时）。
- **会话**：HMAC-SHA256 签名令牌，30 天有效；`timingSafeEqual` 比较签名，防时序攻击。
- **上传**：仅接受 `data:image/*`，校验 PNG / JPEG / WebP 魔数，拒绝伪装文件；单图 4MB、单请求 18MB 上限。
- **XSS**：所有用户内容通过 `textContent` 渲染；唯一的 `innerHTML` 用于服务端生成的验证码 SVG 与固定图标。
- **越权**：每个房间接口都校验成员身份；管理员操作二次校验 `ownerId`；名单仅主理人可见。
- **CSP / 安全头**：`default-src 'self'`、`frame-ancestors 'none'`、`nosniff`、`Referrer-Policy`。
- **路径穿越**：静态资源与媒体路径均在白名单与根目录校验内。

## 多端安装

| 平台 | 方式 |
| --- | --- |
| Android / 鸿蒙 | 浏览器菜单「添加到主屏幕」/ Chrome 安装提示 |
| iOS / iPadOS | Safari → 分享 → 添加到主屏幕 |
| Windows / macOS | Chrome / Edge 地址栏安装图标 |
| 桌面壳（可选） | Tauri / Electron 加载同一地址即可打包 exe / dmg |

## 大赛适配

- 中国大学生计算机设计大赛 · 软件应用与开发
- 中国国际大学生创新大赛（“互联网+”）
- 中国高校计算机大赛 · 移动应用创新赛
- 服务外包创新创业大赛
- 蓝桥杯 · Web 应用开发
- 华为鸿蒙 / 微信小程序赛道（可复用同一后端）

详见 [`docs/设计文档.md`](docs/设计文档.md) 与 [`docs/答辩脚本.md`](docs/答辩脚本.md)。

## 参赛与软著材料

| 材料 | 文件 |
| --- | --- |
| 参赛 PPT（10 页，16:9） | [`docs/净界CleanBoard-参赛PPT.pptx`](docs/净界CleanBoard-参赛PPT.pptx) |
| 设计与开发文档 | [`docs/设计文档.md`](docs/设计文档.md) |
| 5 分钟答辩脚本 | [`docs/答辩脚本.md`](docs/答辩脚本.md) |
| 3 分钟演示视频脚本 | [`docs/演示视频脚本.md`](docs/演示视频脚本.md) |
| 软著申请信息 | [`docs/软著/申请信息.md`](docs/软著/申请信息.md) |
| 软著材料清单 | [`docs/软著/材料清单.md`](docs/软著/材料清单.md) |
| 用户操作手册（11 页） | [`docs/软著/用户操作手册.docx`](docs/软著/用户操作手册.docx) |
| 源程序文档（60 页） | [`docs/软著/源程序.docx`](docs/软著/源程序.docx) |

## 路线图

- [ ] SQLite / PostgreSQL 存储适配器与迁移脚本
- [ ] 真实短信服务商（阿里云 / 腾讯云）与微信开放平台 OAuth
- [ ] 值日排班表与自动提醒（订阅消息 / 邮件）
- [ ] 学期报表导出（Excel / PDF）与学院端汇总大屏
- [ ] 照片 EXIF 校验与重复照片检测
- [ ] Tauri 桌面端与鸿蒙 ArkTS 壳

## English

**CleanBoard** is a liquid-glass duty check-in and evidence ledger for university dorms, classrooms and labs. Duty members submit handwritten signatures, phone numbers and up to 9 cleaning photos; the server stamps the submission time, and the room owner reviews it. Admins can import an Excel/CSV roster to verify student names and IDs, and set invite-code expiry.

Built with **zero third-party dependencies**: a Node.js standard-library backend and vanilla ES modules on the front end. One URL works everywhere via PWA (Android, iOS, Windows, macOS, HarmonyOS).

```bash
node server/index.js     # http://localhost:8787
node server/seed.mjs --reset
node tests/smoke.mjs     # 40 assertions
```

## 素材与许可

- 界面、图标、插画：项目自绘（SVG / CSS），无第三方 UI 框架。
- 演示照片：来自 [Unsplash](https://unsplash.com)（Unsplash License，可免费商用），仅用于演示数据，不影响真实上传流程。
- 代码与设计：**版权所有 © 2026 罗天祥（ltx71），保留所有权利**。未经书面许可，不得复制、商用或用于其他竞赛申报，详见 [LICENSE](LICENSE)。

> 本项目为课程 / 竞赛作品，演示环境不会真实发送短信，验证码直接显示在页面与终端。

---

**净界 CleanBoard** · 版权所有 © 2026 罗天祥 (ltx71) · All Rights Reserved.
