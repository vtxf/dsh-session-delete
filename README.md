# dsh-session-delete

适配 DeepSeek Harness 0.4.0 桌面端。使用 contextMenus 和 workspaceRegistry.deleteSession，工作区归档使用 DSH 自带菜单。

单个会话可从侧栏或会话标题菜单删除。确认后会停止关联任务并永久删除本地历史，包括其子代理和旁支对话。普通分叉会话保留。工作区批量删除包含归档记录，跳过本进程已打开的主会话。

## 安装

已安装原插件的用户请先完全退出 DSH，备份原插件目录，将本仓库的 `client.js`、`index.js`、`package.json`、`cordis.patch.yml` 覆盖到 `~/.dsh/profiles/desktop/node_modules/dsh-session-delete/`，再打开 DSH。Web 版把路径中的 `desktop` 改成 `web`。插件管理器重新安装原版可能会覆盖修改。

新安装时，先将仓库下载到本地，再在对应 profile 目录执行 `pnpm add /path/to/dsh-session-delete`，然后在该目录的 package.json 中将 `dsh-session-delete` 加入 `dsh.profile.bundles` 数组一次。重启后右键点击有历史记录的会话。空白新会话没有行菜单。

## English

Session deletion plugin for DeepSeek Harness 0.4. Install in the desktop or web profile with `pnpm add /path/to/dsh-session-delete`, add `dsh-session-delete` once to the profile's `dsh.profile.bundles` array and restart. Right-click a nonblank session and choose **Delete Session**. Confirmation stops related tasks and permanently deletes local history, including subagents and side conversations. Ordinary forks survive. Bulk deletion includes archived sessions and skips open roots. DSH provides bulk archive.

Run `node --test` to check menu registration and HTTP handlers.

## License

MIT
