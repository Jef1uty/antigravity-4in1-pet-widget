---
name: antigravity-4in1-pet-widget
description: 查询 Antigravity 四合一桌宠挂件的额度状态，或说明如何在 Antigravity 中切换角色（小克 / 哈基米 / GPT龙娘 / 大肥鱼）与管理挂件设置。
---

# Antigravity 四合一桌宠挂件 (`antigravity-4in1-pet-widget`)

当用户询问当前 Antigravity 额度、或如何切换小克/哈基米/GPT龙娘/大肥鱼挂件与调整设置时：

1. **查询实时 Antigravity 额度**：
   - 可运行本地额度引擎获取最新状态：
     ```bash
     node -e "require(require('path').join(require('os').homedir(), '.gemini/config/plugins/antigravity-4in1-pet-widget/src/quota_engine.cjs')).readAntigravityQuota().then(r => console.log(JSON.stringify(r, null, 2)))"
     ```
   - 向用户清晰展示各模型组（Gemini 5小时 / 本周、Claude/GPT）的剩余百分比与重置时间。
2. **常用挂件操作说明**：
   - **左键点击挂件**：按点击队列循环切换「Antigravity 额度泡泡 → 角色专属吐槽台词 → 收起泡泡」（伴随 Q 弹挤压动画与小黄鸭等音效）。
   - **右键点击挂件**：打开挂件设置菜单，支持：
     - 一键切换并置顶角色（**小克 / 小克（动态） / 哈基米（紫瞳） / 哈基米（异瞳） / GPT龙娘 / 大肥鱼**）及导入自定义角色；
     - 打开**「吐槽台词 → 管理各角色吐槽」**可视化新增、删除或恢复默认台词；
     - 调整挂件大小、音效与提示泡泡、按压泡泡队列与外观、避让滚动条、四边吸附与自动翻转、资源管理。
   - **按住拖拽**：自由拖动位置并自动四边吸附，拖到左侧自动水平镜像翻转。
