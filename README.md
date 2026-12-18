# dsh-memory-constraint · 记忆约束

> DSH 侧边栏记忆管理器：编辑全局与各工作区的 `AGENTS.md`，并把长期记忆绑定到会话、按会话注入。
> A DSH sidebar panel for `AGENTS.md` and per-conversation long-term memories.

**Windows / macOS / Linux** · DSH `>=0.2.2-rc.5` · MIT

[![Star History Chart](https://api.star-history.com/svg?repos=masterwsws/dsh-memory-constraint&type=Date)](https://star-history.com/#masterwsws/dsh-memory-constraint&Date)

---

<div align="center">

# ⭐ 如果这个插件帮你省了重复说明的功夫，点个 Star 吧！

每次少写一遍 `AGENTS.md`、少重复一次「记住这个约束」，都是它存在的意义。  
你的一个 Star，就是维护者继续打磨的最大动力。

[![GitHub stars](https://img.shields.io/github/stars/masterwsws/dsh-memory-constraint?style=for-the-badge&logo=github&color=ffd700)](https://github.com/masterwsws/dsh-memory-constraint/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/masterwsws/dsh-memory-constraint?style=for-the-badge&logo=github&color=4c1)](https://github.com/masterwsws/dsh-memory-constraint/forks)
[![GitHub issues](https://img.shields.io/github/issues/masterwsws/dsh-memory-constraint?style=for-the-badge&logo=github&color=blue)](https://github.com/masterwsws/dsh-memory-constraint/issues)
[![npm version](https://img.shields.io/npm/v/dsh-memory-constraint?style=for-the-badge&logo=npm&color=red)](https://www.npmjs.com/package/dsh-memory-constraint)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

**[⭐ 在 GitHub 上点 Star](https://github.com/masterwsws/dsh-memory-constraint/stargazers)** · **[🐛 反馈问题](https://github.com/masterwsws/dsh-memory-constraint/issues)** · **[📦 npm](https://www.npmjs.com/package/dsh-memory-constraint)**

</div>

---

![记忆约束面板](assets/panel-global.png)

## 最近更新（0.4.2）

- 工作区 / 会话列表与 DSH 左栏对齐，并随左栏数据源实时同步（新建、改名、归档后自动更新）。
- 会话按最后提示时间排序，并正确隐藏空会话与子代理 / 旁支会话；归档会话可开关显示。
- 清理旧版本残留的幽灵工作区条目；从左侧栏删除工作区后插件同步移除。
- 修复插件市场详情页无图片的问题。

完整变更见 [CHANGELOG.md](CHANGELOG.md)。

## 功能

**规则文件（AGENTS.md）**
- 全局 Tab：直接编辑 `~/.dsh/AGENTS.md`，保存后立即热加载生效，无需重启会话。
- 工作区 Tab：自动列出 DSH 里所有工作区，点行展开编辑 `AGENTS.md`，带字符数、最近修改时间、已配置/未配置状态。
- 路径行可点击，用系统文件管理器定位文件；「显示隐藏项」可查看被手动隐藏的工作区。
- 未保存内容切 Tab 会拦截提示，避免误丢。

**会话记忆（按会话隔离）**
- 会话 Tab 按工作区分组、可折叠，会话标题与 DSH 左栏同源，实时排序；归档会话默认隐藏，可开关显示。
- 每个会话展开后可绑定若干条记忆，支持搜索筛选、勾选、新建记忆。
- 每条记忆有「级别」：**指令级**（作为约束）与**对话级**（作为上下文）。
- 每个会话可单独决定是否应用到子代理。

**记忆库（可复用）**
- 独立于会话管理记忆：新建、点击行内展开编辑、删除（二次确认）。
- 一条记忆可绑定到任意多个会话，会话被删除/归档不影响记忆库。

**注入**
- 在 `agent/pre-step` 阶段把当前会话绑定的记忆作为一条 user 消息注入，内容变化才重新注入（哈希去重），并整体替换旧注入。
- 注入消息来源标记为 `memory-constraint` / `form: instructions`，可在会话里识别。

**同步**
- 工作区目录被删除即从列表消失；会话删除后其私有记忆自动清理；归档会话的记忆保留。

---

## 安装

**通过插件市场（推荐）**：在 DSH 的 Plugins 页面搜索 `dsh-memory-constraint` 安装并启用。

**通过 npm**：

```sh
dsh plugin --profile web add dsh-memory-constraint
```

**从源码（开发）**：把本仓库目录以 `link:` 方式装进 profile，然后重启 DSH。

安装后打开左侧栏「记忆约束」入口即可使用。Host 端代码改动需要重启 DSH；客户端面板代码刷新页面即可。

---

## 注入原理

```
会话绑定记忆
   │  agent/pre-step（每一步请求前检查）
   ▼
计算内容哈希 → 与上下文中已有注入比对
   │  相同：跳过
   │  不同：移除旧的 memory-constraint 消息，追加新的一条
   ▼
一条 user 消息：
  【记忆约束·指令级】以下约束必须遵守……
  【对话记忆】……（对话级）
```

- 没有任何绑定时完全跳过，不产生额外请求。
- 子代理默认不注入；会话里可单独打开。
- 注入消息的约束力弱于用户直接指令，硬性规则建议写进 `AGENTS.md`。

---

## 数据位置

| 内容 | 路径 |
|---|---|
| 配置（工作区、绑定、记忆） | `~/.dsh/memory-constraint/config.json` |
| 记忆镜像文件 | `~/.dsh/memory-constraint/memories/<id>.md` |

旧版本（`dsh-memory-scope`）的数据目录会在首次启动时自动复制到新目录，原目录保留。

---

## 兼容性与限制

- **跨平台**：Windows / macOS / Linux 均可安装；纯 JavaScript，不区分 x86 / x64 / arm64。Windows 已实测，macOS / Linux 按 DSH 的跨平台路径规则实现（尚未在真机上验证）。
- 插件 HTTP 路由没有 DSH 鉴权，只接受同源/本机回环请求（Host、Origin、Sec-Fetch-Site 三重校验）；同机其他网页无法调用。
- 定位文件会调用系统文件管理器：Windows 用 `explorer.exe /select`，macOS 用 `open -R`，Linux 用 `xdg-open`。
- DSH 大版本升级后请重开面板验证：面板出现、工作区列表非空、保存生效、记忆注入正常。
- 会话标题读取自 DSH 的 `sessionQuery` 服务；无标题会话不显示，与 DSH 左栏保持一致。

---

## 开发与测试

```sh
node --test test/
```

测试覆盖：工作区路径 DFS 还原、会话扫描与标题解析、注入去重/替换、记忆绑定与清理。

## 许可证

MIT

---

<div align="center">

**⭐ 看到这里了？顺手点个 Star 不让这行字白写 → [GitHub Star](https://github.com/masterwsws/dsh-memory-constraint/stargazers)**

</div>
