# otools-live · 人体保养中心

OTools 独立插件（与宿主仓平级，不在 `otools/plugins/` 内）。基于鼠尾草淡绿设计稿实现：把喝水、护眼、吃药这类反复发生的小事管起来，提供 PANEL 主面板、桌面迷你窗与居中提醒窗。

## 功能

- 两种提醒节奏：每隔 N 分钟循环 / 每天固定时刻；打卡后自动重新计时
- 倒计时、超时高亮、延后 5 分钟、删除后 5 秒内撤销
- 今日打卡统计、完成度环、近 7 日节奏、12 点圆点条
- 常用预设（含「吃药药」）一键加入；自定义提醒可选 8 色图标主题
- 偏好设置：浅色 / 深色 / 跟随系统、窗口不透明度、迷你窗与居中弹窗开关、提前量
- 三类窗口：PANEL 主面板 1100×720、桌面迷你窗 300×68、居中提醒窗 560×400
- 八种语言：zh-CN / en-US / ja-JP / ko-KR / de-DE / ru-RU / es-ES / ar-SA

## 开发

```bash
npm install
npm run dev        # http://127.0.0.1:6593
npm run build      # 类型检查 + vite 构建到 dist/
npm run preview    # http://127.0.0.1:6594 预览 dist/
npm run pack       # 构建 + 打包 .oplg + 校验
npm test           # 发布脚本单测
```

浏览器预览没有宿主窗口命令，额外窗口以新标签页降级：`?mini=1` 迷你窗、`?alert=1&id=<提醒ID>` 提醒窗。两者与主面板通过同源 `localStorage` + `BroadcastChannel` 共享状态。

## 自定义窗口

主面板是 `openMode: "panel"`。额外窗口走宿主命令，不需要 native：

```js
window.__TAURI_INTERNALS__.invoke('open_custom_plugin_window', {
  windowId: 'reminder-mini',
  url: 'index.html?mini=1',
  options: { width: 300, height: 68, windowType: 'overlay', /* ... */ },
});
```

- `reminder-mini`：300×68 全圆角胶囊，`windowType: overlay`、置顶、跳过任务栏、位置记忆；显示最紧急提醒，可直接打卡 / 关闭 /「展开」。展开走宿主 `request_panel_open_plugin`，在宿主 PANEL 中打开并聚焦本插件（而非新建独立窗口）；浏览器预览 / 老宿主无该命令时降级为独立窗口。
- 位置记忆独立于三窗口共享的 state，存 `localStorage:otools-live:mini-position`（逻辑像素，拖动后由 `tauri://move` 去抖落盘），避免提醒窗打卡时广播旧 state 把位置冲掉、导致迷你窗重开后回到屏幕中央。
- `reminder-alert`：560×400，提前 1 分钟自动弹出，省略 x/y 由宿主居中；打卡完成 / 延后 5 分钟 / 忽略，Esc 关闭。
- 同一 `windowId` 重复调用只唤回已有窗口；同一到期时刻的弹窗用 `localStorage` 标记去重，三个窗口不会重复弹。

## 计时与常驻

打卡时间、到期时间、历史都落在本地 `state.json` 语义的 localStorage（`otools-live:state-v1`）。开启桌面迷你窗时由独立 webview 持续计时并在到期前弹窗；关闭全部窗口后不再后台推送，下次打开会按墙上时间重新计算倒计时并标出超时项（离线补偿）。托盘、全局热键、开机自启由 OTools 宿主托管。

## 目录

```
src/                 Vue 3 组件、store、窗口桥、主题与 i18n
i18n/                八语言字典（键集合一致）
scripts/             pack/verify/serve + 市场发布脚本
plugin.json          清单（panel 1100×720 + customWindow 默认配置）
logo.svg             根目录图标（宿主硬契约）
```

## 许可

MIT。图标路径自行绘制，无第三方位图素材。
