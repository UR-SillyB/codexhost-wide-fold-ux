# Wide Fold UX · CodexHost 阔折叠屏原生布局插件（DSH 雾蓝玻璃）

面向阔折叠屏与宽比例触控设备的 [CodexHost](https://github.com/BytePioneer-AI/codex-host) Web 界面增强插件（扩展 ID：`wide-fold-ux`，纯前端零后端），v1.1.0 全面融合 **DSH Go 雾蓝玻璃视觉（Mist Glass）** 与 **6 套低饱和 OKLCH 配色**，并已完成 **小米 18 Fold（Xiaomi 18 Fold）** 外屏竖屏与内屏展开横屏实机帧率压测与交互调优。

默认 **自动识别** 模式仅在宽比例触控设备（如阔折叠屏外屏竖屏 / 内屏横屏 / 宽屏触控平板）启用，普通桌面电脑浏览器保持原样；也支持在插件设置中切换为「所有触控设备」或「始终生效」预览。

---

## 实机布局预览（小米 18 Fold）

| 内屏展开横屏 · 48 px Duo 侧轨 | 外屏竖屏 · 会话标签与侧轨同步 |
| :---: | :---: |
| ![小米 18 Fold 内屏展开横屏布局](assets/screenshot-inner-landscape.jpg) | ![小米 18 Fold 外屏竖屏布局](assets/screenshot-outer-portrait.jpg) |

---

## 实机测试说明

本插件已在 **小米 18 Fold（Xiaomi 18 Fold）** 上完成多轮真实使用与专项验证：
- **双形态切换**：外屏竖屏与内屏展开横屏之间折合切换、侧轨自动启停、模型/推理双栏面板折痕避让。
- **高频触控手势**：左侧会话抽屉与右侧工具栏（预览 / 全屏）高频左右滑出、滑出后轻触防抖动误触发、与宿主手机端原生抽屉协同。
- **输入法与排版**：聊天输入框多行草稿与软键盘同帧跟手、设置弹窗弹出输入法锁定可视区防闪烁、输入框居中无右侧白边。
- **状态同步**：Duo 侧轨会话任务环与 CodexHost 会话标签页 1:1 同步、后台完成小蓝点点按清除、双环配额与实时上下文统计浮层。

---

## 核心功能

### 0. DSH 雾蓝玻璃视觉与 6 套低饱和配色（v1.1.0 新增）
- **Mist Glass 毛玻璃视觉体系**：默认启用与原生 App 对齐的雾蓝玻璃视觉（支持浅色雾蓝 / 深色深海岩灰自动跟随宿主主题），涵盖 48 px Duo 侧轨、Mist 渐隐顶栏与悬浮胶囊、重设计的侧边栏（胶囊主机筛选栏、大圆角新建会话、雾蓝选中态、底部悬浮主机卡）以及同心圆角悬浮输入区，也可在插件设置中一键开关。
- **6 套护眼 OKLCH 配色预设**：内置 **雾蓝（Mist）**、**黛青（Daiqing）**、**暮紫（Dusk）**、**松石（Turquoise）**、**琥珀（Amber）**、**石墨（Graphite）**，既可在设置页切换，也能在 Duo 侧轨配额/统计浮层底部一键秒切。

### 1. 48 px Duo 侧边操作轨（支持左 / 右换边）
- **顶部导航**：侧边栏开关 + 顶栏展开/收起开关（默认展开，且状态持久保存，切换任务不重置）。
- **会话标签任务环（1:1 同步标签页）**：
  - 与 CodexHost 会话标签页严格保持一致（实时读取顶栏标签条与 `codexhost.web.session-tabs.v2:local`，最多展示 3 项窗口），切换任务不打乱顺序，关闭、清空或 60 分钟自动过期即时同步。
  - 采用 CodexHost「会话树-简洁」风格的 Harness 图标 + 外圈状态环（运行中旋转、待审批/待回答呼吸橙环、已完成绿环）；后台任务完成时右上角亮起**小蓝点提醒**，点击查看后立即消失；当前激活任务采用轻柔浅色高亮。
- **内置原生双环配额**：直接查询同源配额接口，双环直观显示 5 小时与周额度，点按弹出各账号详细进度条与刷新按钮，自动隐藏宿主悬浮配额球。
- **底部快捷操作与实时会话统计**：
  - 中/下分割线下方集成**上下文统计环**（显示当前上下文占用百分比，点按弹出实时统计浮层：上下文进度条、输出速度、缓存命中率、费用、剩余额度与宿主指示器）。
  - 紧接桌面截图、语音输入与添加文件/指令按钮（录音时完整保留宿主实时录音控制条）。
  - 软键盘弹出压缩高度时自动隐藏次要元素，确保核心按钮与首个配额环始终可点。

### 2. 顺滑双侧抽屉手势与 120Hz 渲染优化
- **全区域左滑 / 右滑开合**：外屏左半屏任意位置右滑（含按钮、工具卡片或横向容器左边界上方）均可顺滑展开左侧会话栏；左滑展开右侧工具栏（支持 `预览 → 全屏 → 预览 → 关闭` 两段手势及工具栏尺寸切换按钮），并内置轻触防闪出守卫与关闭防跳变续接。
- **GPU 屏外预排版与零模糊开销**：通过 `--dsh-backdrop-override: none` 统一关闭宿主 65+ 处高频 `backdrop-filter` 回读，移除抽屉滑动期的整屏圆角遮罩与模糊阴影、首帧推迟重型 DOM 扫描、零重解析 CSS 变量更新与 `100lvh` 锁定雾蓝画布，小米 18 Fold 实机 `dumpsys gfxinfo` 抽屉帧率较官方原版提升 2 倍以上、GPU 耗时砍半。
- **手势避让与原生协同**：自动避让斜向滚动、横向代码块、文本选择、交互卡片、编辑器与终端区域，并与 CodexHost 0.62+ 手机端原生弹簧抽屉无缝协同。

### 3. 折叠屏阅读、折痕避让与输入法优化
- **折痕避让**：内屏横屏展开模型与推理强度面板时，自动避开中轴折痕分列展示，空间不足自动回退为带返回键的单面板。
- **输入法防闪烁**：设置页与模态弹窗弹出软键盘时，外层蒙层锁定 `visualViewport` 并顶部锚定、抑制模糊与动画重播；聊天输入区同帧跟随可视区高度变化，多行草稿在框内独立滚动，不引发页面二次跳动。
- **画布居中与三档触控密度**：全面屏无边框画布、清理桌面滚动条/摘要岛残留预留避免输入框偏左与右侧白边；内置紧凑 / 均衡 / 宽松三档按钮尺寸与会话行高，并自动精简左侧栏快捷入口与底栏换行排版。

---

## 安装方式

### 方式一：CodexHost 插件市场（提交审核上架后）
在 CodexHost Web / Desktop 的 **设置 → 扩展插件** 中搜索 **Wide Fold UX** 一键安装并启用。

### 方式二：导入 Release ZIP 安装包
1. 前往本仓库 [Releases](https://github.com/UR-SillyB/codexhost-wide-fold-ux/releases) 下载最新版 `wide-fold-ux.zip`。
2. 打开 CodexHost **设置 → 扩展插件 → 导入 ZIP**，选择安装包并启用，刷新网页生效。

### 方式三：本地源码打包安装（开发者）
```sh
node scripts/install-local.mjs --zip-only   # 仅构建并校验 outputs/wide-fold-ux.zip
node scripts/install-local.mjs              # 打包、安装至 ~/.codexhost/host-extensions/wide-fold-ux 并启用
node scripts/install-local.mjs --no-enable  # 仅更新文件，保持当前启用状态
```

---

## 回归测试

本仓库内置 17 项基于 Playwright 的离线回归测试（覆盖原生扩展加载器、多尺寸布局、三档控件、会话标签任务环、上下文统计浮层、软键盘、设置页输入法、长列表滚动、双向手势、右栏两段滑出、手机端原生抽屉、240 次连续交替压测、动画采样、卸载清理、配额与零重排拖动性能）：

```sh
npm install
npm test
```

默认读取 `/Applications/codexhost.app/Contents/Resources/app/web` 静态前端（全程拦截网络与 WebSocket，不访问真实账号或后端），可通过 `CODEXHOST_WEB`、`WFU_BROWSER`、`WFU_DIR` 自定义路径。

---

## English Overview

**Wide Fold UX v1.1** (`wide-fold-ux`) is a frontend-only CodexHost Web extension built for wide-foldable phones and touch tablets, featuring the **DSH Go Mist Glass** visual theme with **6 low-chroma OKLCH accents** and 120Hz mobile GPU optimizations, tested and tuned on **Xiaomi 18 Fold** across both outer portrait and inner unfolded landscape postures. In `auto` mode it activates only on wide-ratio touch screens and leaves desktop browsers untouched.

- **DSH Mist Glass & 6 Accents**: Optional frosted-glass theme (light Mist / dark Deep-Sea Slate) with 6 curated accents (**Mist**, **Daiqing**, **Dusk**, **Turquoise**, **Amber**, **Graphite**) switchable in settings or directly from the quota/metrics popovers.
- **48 px Duo Side Rail (left/right)**: Refined 20×20 vector icons, sidebar & persistent topbar toggle, 1-to-1 session-tab task rings (with tap-to-clear completion reminder dots and subtle active highlight), built-in dual-ring quota orbs, a bottom-section context/speed gauge popover, and mirrored composer actions.
- **Bidirectional Drawer Swipes & 120Hz Performance**: Full left-half right-swipe support on phones, pre-sized off-screen GPU overlay drawers, light-swipe flash protection, `--dsh-backdrop-override: none` killing 65+ host blur passes, first-frame DOM scan deferral, and `100lvh`-locked Mist canvas (2× faster drawer p99 & 50% lower GPU cost than vanilla WebView on Xiaomi 18 Fold).
- **Foldable Ergonomics & IME Stability**: Crease-aware dual-pane model picker, three touch-target density tiers, centered composer with no phantom right margin, and flicker-free `visualViewport`-pinned settings dialogs while the virtual keyboard is open.

## License

MIT
