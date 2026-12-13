# Antigravity 四合一桌宠挂件 (`antigravity-4in1-pet-widget`)

一款专为 **Google Antigravity** 打造的应用内四合一多角色桌宠挂件插件。完整保留小克原版的 Q 弹按压手感、SVG 思考气泡、音效组、吸附翻转与自定义编辑器体验，内置 **小克 / 哈基米（Gemini 猫娘）/ GPT龙娘 / 大肥鱼（DeepSeek 鲸鱼娘）** 四家 AI 模型娘一键切换，并仅保留纯粹的 **Antigravity 实时额度查询**。

---

## 核心特性

### 1. 四合一 · 6 款内置角色一键切换（自动记忆上次角色）
| 角色 | 说明 | 气泡主题配色 | 专属吐槽池 |
| --- | --- | --- | --- |
| **小克** | Claude 经典静态立绘 | 暖陶红 `#d97757` | 原版小克吐槽 + 新增 AGY/Dario 梗（43 条） |
| **小克（动态）** | 高清 WebP 动图（内置 512px HD 包） | 暖陶红 `#d97757` | 同小克台词池（43 条） |
| **哈基米（紫瞳）** | Gemini 经典紫瞳猫娘 | 星耀紫 `#6d4aff` | Gemini 专属吐槽（宇宙耻辱 / 假装看不见地区 / 吃大米 / Neon&Carbon / 子代理等，56 条） |
| **哈基米（异瞳）** | Gemini 粉金异瞳猫娘 | 星耀紫 `#6d4aff` | 同哈基米台词池（56 条） |
| **GPT龙娘** | GPT 龙娘立绘 | 银紫 `#6f61a0` | GPT 龙娘原版吐槽 + 新梗（55 条） |
| **大肥鱼** | DeepSeek 鲸鱼娘立绘 | 靛蓝 `#203170` | 大肥鱼原版吐槽（40 条） |

- **记住上次角色**：重启 Antigravity 后首帧直接渲染上次关闭时使用的角色，不闪烁默认角色。
- **角色置顶与自定义**：全部 6 款内置角色与自行导入的图片/动图角色均支持图钉（📌）置顶并持久化。

### 2. 纯粹的 Antigravity 额度查询
- 彻底移除记账功能以及 Claude / Codex / DeepSeek 等外部额度切换，仅保留 **Antigravity** 自身额度。
- 自动连接本地 Antigravity Language Server，每 5 秒同步 **Gemini 5h / Gemini 周 / Claude/GPT** 剩余百分比与重置时间，点击挂件即可弹出 4 行清晰展示。
- 监听本地 `transcript.jsonl`，每轮 AI 对话完成后自动触发提示音与气泡播报。

### 3. 可视化「吐槽台词管理」
- 右键挂件打开菜单 → **「吐槽台词」→「管理各角色吐槽」**：
  - 按 `小克 / 哈基米 / GPT龙娘 / 大肥鱼` 分标签查看全部台词；
  - 支持随时**新增吐槽**（可选普通权重 / 高频出现 / 稀有彩蛋）、关键词**搜索**、**逐条删除**以及**一键恢复默认**；
  - 所有改动实时生效并持久化到本地 `~/.gemini/config/plugins/antigravity-4in1-pet-widget/data/dialogues.json`，重启不丢失。

### 4. 细节打磨
- **椭圆几何自适应排版**：自动修正经典气泡纵向视觉中心，长吐槽按椭圆四角边距温和缩放、中段标点优先换行、短句自动放大字号，且为哈基米 / GPT龙娘 / 大肥鱼的气泡框做了防遮挡呆毛/猫耳左移偏移。
- **按压音效 0 延迟**：鼠标悬停在挂件上时自动预唤醒 Windows `AudioContext`，消除闲置后首次点击小黄鸭发声延迟。
- **完整保留小克原版玩法**：Q 弹按压形变、连戳 `rua.gif` 彩蛋、多种按压/松开音效组与自定义裁剪导入、按压泡泡队列与样式编辑器、避让滚动条、四边吸附与靠左自动水平翻转。

---

## 环境要求

- **Google Antigravity** 桌面客户端（支持 Windows；macOS / Linux 可通过脚本安装）
- **Node.js >= 18**（安装脚本与本地挂件服务运行依赖）

---

## 安装方法

### 方式一：下载 Release 压缩包一键安装（推荐）

1. 前往本仓库的 **Releases** 页面，下载最新版的 `antigravity-4in1-pet-widget-v1.0.0.zip` 并解压到任意目录。
2. 如之前装过 `gemini-neko-cockpit` 等同位置挂件插件，建议先在 Antigravity 插件设置中关闭以免画面重叠（安装脚本也会自动清理旧 HUD 注入块）。
3. **Windows**：双击运行 **`双击安装四合一桌宠挂件.bat`**（会自动关闭 Antigravity、同步插件到 `~/.gemini/config/plugins/antigravity-4in1-pet-widget`、安全写入 `app.asar` 补丁并重启 Antigravity）。
4. **macOS / Linux**：先完全退出 Antigravity，然后在终端执行：
   ```bash
   chmod +x install.sh && ./install.sh
   ```

### 方式二：从源码安装

```bash
git clone https://github.com/Jef1uty/antigravity-4in1-pet-widget.git
cd antigravity-4in1-pet-widget

# 如修改过 src/dialogues.cjs 或 src/build_widget.cjs，先重新构建前端脚本
npm run build

# 安装插件并修补 Antigravity（Windows 下也可直接双击 双击安装四合一桌宠挂件.bat）
npm run install-plugin
```

> **提示**：仅修改 `src/dialogues.cjs`、`src/build_widget.cjs` 或 `app/server.mjs` 后，只需运行 `npm run build && npm run install-plugin:files` 并手动重启 Antigravity 即可，无需重新修改 `app.asar`。

---

## 卸载方法

- **Windows**：双击运行 **`双击卸载四合一桌宠挂件.bat`**，会自动还原 `app.asar` 并移除插件目录。
- **macOS / Linux**：退出 Antigravity 后执行 `./uninstall.sh`（或 `node setup.cjs --uninstall`）。

---

## 常用操作与自定义

| 操作 | 效果 |
| --- | --- |
| **左键点击挂件** | 依次循环弹出：Antigravity 额度 → 当前角色随机吐槽 → 收起气泡 |
| **右键点击挂件** | 打开挂件设置菜单（切换/置顶角色、大小、音效与提示、按压泡泡设置、吐槽台词管理、吸附翻转、资源管理） |
| **按住左键拖拽** | 移动挂件位置，松手自动吸附屏幕边缘（靠左自动水平翻转） |
| **点击菜单 → 吐槽台词** | 图形化新增、删除、搜索或恢复各角色的吐槽台词 |
| **点击菜单 → 按压泡泡设置** | 自定义点击轮播队列、气泡形状、图文模块与跑马灯特效 |

---

## 目录结构

```text
antigravity-4in1-pet-widget/
├── app/
│   ├── server.mjs                        # 本地挂件 HTTP 服务（角色/台词/置顶持久化 + AGY 实时额度路由）
│   ├── assets/                           # 小克原版静态图、动图与音效素材
│   ├── hd/                               # 小克 512px 高清动图资源
│   └── lib/                              # 原始挂件服务/前端与构建产物 xiaoke-widget.js
├── assets/
│   ├── logo.png                          # 插件图标
│   └── chars/                            # 哈基米（紫瞳/异瞳）、GPT龙娘、大肥鱼内置角色立绘
├── hud/
│   ├── main_bridge.js                    # Electron 主进程薄桥接（拉起本地服务 + 回合结束通知）
│   └── preload_hud.js                    # Electron 渲染层薄加载器（注入挂件脚本）
├── sidecars/antigravity-4in1-pet/        # Antigravity sidecar 清单与额度查询服务
├── skills/antigravity-4in1-pet-widget/   # Antigravity Agent Skill 说明
├── src/
│   ├── asar_patcher.js                   # 无损 ASAR 读取、补丁写入与完整性校验器
│   ├── build_widget.cjs                  # 前端挂件构建脚本（基于 xiaoke-widget.orig.js 注入补丁）
│   ├── dialogues.cjs                     # 4 大角色默认吐槽台词池
│   └── quota_engine.cjs                  # Antigravity Language Server 额度读取与回合结束检测
├── setup.cjs                             # 安装 / 卸载 / 状态检查脚本
├── plugin.json                           # Antigravity 插件清单
├── package.json                          # npm 快捷脚本
├── 双击安装四合一桌宠挂件.bat              # Windows 一键安装脚本
├── 双击卸载四合一桌宠挂件.bat              # Windows 一键卸载脚本
├── install.sh / uninstall.sh             # macOS / Linux 安装与卸载脚本
└── LICENSE                               # MIT 开源协议
```

---

## 常见问题

1. **Antigravity 更新版本后挂件不显示了怎么办？在插件管理里关闭再启用有用吗？**
   - **关闭再启用无效**：Antigravity 自动更新会整包覆盖 `resources/app.asar` 并清空挂件注入块；在插件管理器中“关闭 → 重新启用”只会启停 `sidecar` 与 `skills`，不会重新写入 `app.asar` 补丁。
   - **正确恢复方法**：重新双击一次 **`双击安装四合一桌宠挂件.bat`**（macOS / Linux 退出客户端后运行 `./install.sh`）并重启 Antigravity 即可恢复。你的角色选择、置顶状态和自定义吐槽台词都保存在 `~/.gemini/config/plugins/antigravity-4in1-pet-widget/data/` 中，不会因更新或重装补丁而丢失。
2. **杀毒软件或文件占用导致 `app.asar` 写入失败？**
   安装脚本会自动生成暂存文件 `app.asar.4in1-pet-staged`。完全退出 Antigravity 后运行 `node setup.cjs --apply-staged` 即可完成替换。
3. **如何检查当前安装状态？**
   在项目目录执行 `node setup.cjs --check`，会输出插件目录与 `app.asar` 补丁的健康状态。

---

## 致谢与参考项目

本项目在开发与角色/台词/交互设计中参考并整合了以下优秀项目，特此致谢：

- [dsh-xiaoke-widget](https://github.com/aklnaaw/dsh-xiaoke-widget)（小克桌宠核心交互、气泡引擎、音效与设置体系）
- [antigravity-observer](https://github.com/yunjuanyunshu114-byte/antigravity-observer)（Antigravity 客户端集成思路与哈基米角色素材参考）
- [DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)（大肥鱼角色与原版吐槽台词）
- [dsh-gpt-niang-widget](https://github.com/xixingyingmie/dsh-gpt-niang-widget)（GPT 龙娘角色与原版吐槽台词）

> **声明**：各内置角色立绘与音频素材版权归原作者及对应社区创作者所有，本项目仅作学习与个人桌面交互用途；如需商用或二次分发请遵守原素材许可协议。

---

## License

[MIT](./LICENSE)
