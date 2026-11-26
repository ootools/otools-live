/**
 * Panel 插件的额外窗口。
 *
 * 宿主提供 open_custom_plugin_window / list_custom_plugin_windows /
 * close_custom_plugin_windows；同一个 windowId 重复调用只会唤回已有窗口。
 * 浏览器预览（vite dev / serve-dist）没有这些命令，退化为新标签页，
 * 三套页面靠同一份 URL 参数 + localStorage + BroadcastChannel 共享状态。
 */
import { listen } from 'otools-plugin-sdk';

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

type TauriWindow = Window & {
  __TAURI_INTERNALS__?: {
    invoke?: Invoke;
    metadata?: { currentWindow?: { label?: string } };
  };
  otools?: { invoke?: Invoke };
  /** 宿主为自定义窗口注入的插件身份（custom.rs 的 metadata）。 */
  __OTOOLS_CUSTOM_WINDOW__?: { pluginUuid?: string; pluginSource?: string; windowId?: string };
};

function invokeFn(): Invoke | null {
  if (typeof window === 'undefined') return null;
  const bridge = window as TauriWindow;
  const fn = bridge.__TAURI_INTERNALS__?.invoke ?? bridge.otools?.invoke;
  return typeof fn === 'function' ? fn.bind(bridge.__TAURI_INTERNALS__ ?? bridge.otools) : null;
}

export function isNativeHost(): boolean {
  return invokeFn() !== null;
}

function fallbackOpen(query: string): void {
  const url = new URL(window.location.href);
  url.search = query;
  window.open(url.toString(), '_blank');
}

export async function openMiniWindow(position?: { x: number; y: number }): Promise<boolean> {
  const query = 'mini=1';
  const invoke = invokeFn();
  if (!invoke) {
    fallbackOpen(query);
    return false;
  }
  try {
    await invoke('open_custom_plugin_window', {
      windowId: 'reminder-mini',
      title: '人体保养中心 · 迷你窗',
      url: `index.html?${query}`,
      options: {
        width: 300,
        height: 68,
        transparent: true,
        decorations: false,
        shadow: false,
        resizable: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        windowType: 'overlay',
        ...(position ? { x: position.x, y: position.y } : {}),
      },
    });
    return true;
  } catch (error) {
    console.error('[otools-live] 迷你窗创建失败', error);
    return false;
  }
}

export async function openAlertWindow(reminderId: string): Promise<boolean> {
  const query = `alert=1&id=${encodeURIComponent(reminderId)}`;
  const invoke = invokeFn();
  if (!invoke) {
    fallbackOpen(query);
    return false;
  }
  try {
    await invoke('open_custom_plugin_window', {
      windowId: 'reminder-alert',
      title: '该提醒了',
      url: `index.html?${query}`,
      options: {
        width: 560,
        height: 400,
        transparent: true,
        decorations: false,
        shadow: false,
        resizable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        // Do not inherit the manifest's mini-window overlay class.
        windowType: 'workspace',
      },
    });
    return true;
  } catch (error) {
    console.error('[otools-live] 提醒窗创建失败', error);
    return false;
  }
}

/**
 * 从迷你窗「展开」：让宿主在 PANEL 中打开并聚焦本插件，而不是再开一个独立窗口。
 *
 * 宿主命令 request_panel_open_plugin 接受 `source:uuid`，会唤起 Panel 并在其中
 * 打开对应插件的标签页。pluginRef 由宿主为自定义窗口注入的身份拼出，切回浏览器
 * 预览或拿不到身份时退化为独立窗口，保证始终有可见响应。
 */
export async function openMainPanelInPanel(): Promise<boolean> {
  const invoke = invokeFn();
  if (!invoke) {
    return openMainPanelWindow();
  }
  const identity = (window as TauriWindow).__OTOOLS_CUSTOM_WINDOW__;
  const uuid = String(identity?.pluginUuid ?? '').trim();
  if (!uuid) {
    return openMainPanelWindow();
  }
  const source = String(identity?.pluginSource ?? 'market').trim().toLowerCase() || 'market';
  const pluginRef = `${source}:${uuid.toLowerCase()}`;
  try {
    await invoke('request_panel_open_plugin', { pluginRef, silent: false });
    return true;
  } catch (error) {
    console.error('[otools-live] 在 PANEL 中打开失败', error);
    // 老版本宿主可能没有该命令，退回独立窗口以免无响应。
    return openMainPanelWindow();
  }
}

export async function openMainPanelWindow(): Promise<boolean> {
  const invoke = invokeFn();
  if (!invoke) {
    fallbackOpen('');
    return false;
  }
  try {
    await invoke('open_custom_plugin_window', {
      windowId: 'reminder-main',
      title: '人体保养中心',
      url: 'index.html',
      options: { width: 1100, height: 720, transparent: false, decorations: true, resizable: true, windowType: 'workspace' },
    });
    return true;
  } catch (error) {
    console.error('[otools-live] 主面板窗口创建失败', error);
    return false;
  }
}

export async function closeCurrentWindow(): Promise<void> {
  const invoke = invokeFn();
  if (!invoke) {
    window.close();
    return;
  }
  try {
    await invoke('plugin:window|close');
  } catch {
    // 无边框窗口可能不支持 close，退回隐藏。
    try {
      await invoke('plugin:window|hide');
    } catch {
      // 忽略。
    }
  }
}

export async function startWindowDrag(): Promise<void> {
  const invoke = invokeFn();
  if (!invoke) return;
  try {
    await invoke('plugin:window|start_dragging');
  } catch {
    // 浏览器预览或权限不足时忽略。
  }
}

/**
 * 读取当前窗口位置，统一返回**逻辑像素**。
 *
 * Tauri 的 `outer_position` 返回物理像素，而宿主 `open_custom_plugin_window`
 * 收到 x/y 后是按逻辑像素 set_position 的。两者单位必须一致，否则在 Retina
 * (scale=2) 上位置会翻倍、漂移甚至跑出屏幕。故这里除以 scale_factor。
 */
export async function currentWindowPosition(): Promise<{ x: number; y: number } | null> {
  const invoke = invokeFn();
  if (!invoke) return null;
  try {
    const physical = (await invoke('plugin:window|outer_position')) as { x: number; y: number };
    if (typeof physical?.x !== 'number' || typeof physical?.y !== 'number') return null;
    let scale = 1;
    try {
      const factor = await invoke('plugin:window|scale_factor');
      if (typeof factor === 'number' && Number.isFinite(factor) && factor > 0) scale = factor;
    } catch {
      // 拿不到缩放比时按 1 处理，至少不会比原来更糟。
    }
    return { x: physical.x / scale, y: physical.y / scale };
  } catch {
    return null;
  }
}

/**
 * 监听当前窗口被移动（拖动结束后触发，不依赖不可靠的 DOM pointerup）。
 * 系统级拖动（start_dragging）期间 webview 收不到 pointerup，只有窗口
 * 真正移动后 Tauri 才发 tauri://move，用它保存位置才可靠。
 */
export async function watchWindowMove(handler: () => void): Promise<() => void> {
  const invoke = invokeFn();
  if (!invoke) return () => undefined;
  const label = (window as TauriWindow).__TAURI_INTERNALS__?.metadata?.currentWindow?.label;
  try {
    const unlisten = await listen<void>(
      'tauri://move',
      () => handler(),
      label ? { target: { kind: 'Window', label } } : undefined,
    );
    return () => { void unlisten(); };
  } catch {
    return () => undefined;
  }
}

/**
 * 跨窗口关闭迷你窗。
 *
 * 宿主只有 close_custom_plugin_windows（关掉本插件的全部自定义窗口），
 * 没有按 windowId 单关的命令，直接调用会连提醒窗一起关掉。因此开关关闭时
 * 通过插件内部的广播通道通知迷你窗自己 closeCurrentWindow()。
 */
const CONTROL_CHANNEL = 'otools-live:control';
const CLOSE_MINI = 'close-mini';

export function broadcastCloseMini(): void {
  try {
    const channel = new BroadcastChannel(CONTROL_CHANNEL);
    channel.postMessage({ type: CLOSE_MINI });
    channel.close();
  } catch {
    // 通道不可用时忽略，迷你窗仍可通过自身关闭按钮关掉。
  }
}

export function watchCloseMiniRequest(handler: () => void): () => void {
  try {
    const channel = new BroadcastChannel(CONTROL_CHANNEL);
    channel.onmessage = (event: MessageEvent) => {
      if (event.data?.type === CLOSE_MINI) handler();
    };
    return () => channel.close();
  } catch {
    return () => undefined;
  }
}
