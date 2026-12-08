# dsh-memory-constraint 会话级记忆（B 路线）实施计划

> 状态：方案已与用户确认（2026-12-07），待从阶段 6 开始实施。
> 前置：阶段 0–5（全局 / 工作区 AGENTS.md 管理）已完成，待最终验收。

## 一、已确认的决策

1. 走 B 路线：`agent/pre-step` 注入 durable 用户角色消息，不伪造 `kind:'user'`，用 `source.form = 'instructions'`。
2. 默认严格隔离、不向上回退：只注入 `session:<当前会话id>` 绑定的记忆；`workspace:` / `global` 是显式共享。
3. 不做硬性长度限制：单条与合并后均不截断；面板显示「本次注入 X 字 / Y 条」并在超上下文预算约 30% 时给黄色警告（仅提示）。
4. 会话级开关「本会话启用记忆注入」，默认开。
5. 子代理不注入（`header.origin === 'subagent'` 或 `delegationDepth > 0`）。
6. 记忆不变不重复注入（哈希去重），异常全部兜底、不阻塞请求。

## 二、数据模型（`~/.dsh/memory-constraint/config.json` v2）

```json
{
  "version": 2,
  "workspaces": [],
  "hiddenSessionDirs": [],
  "memories": [{ "id": "mem-3f2a", "name": "回答风格", "text": "...", "createdAt": "..." }],
  "bindings": [
    { "target": "session:session-bb06...", "memoryIds": ["mem-3f2a"] },
    { "target": "workspace:D:\\...\\work", "memoryIds": ["mem-3f2a"] },
    { "target": "global", "memoryIds": [] }
  ]
}
```

v1 → v2 迁移：缺 `memories` / `bindings` 时置空，不影响现有配置。

## 三、服务端 API

| 方法 | 入参 | 返回 |
|---|---|---|
| `memScope.sessions` | `{ workspace?, refresh? }` | `{ sessions: [{ id, title, workspace, createdAt, lastActive, size, hasMemory }] }` |
| `memScope.memories` | — | `{ memories, bindings, injectionEnabled }` |
| `memScope.saveMemory` | `{ id?, name, text, enabled? }` | `{ ok, memories }` |
| `memScope.deleteMemory` | `{ id }` | `{ ok, memories }` |
| `memScope.bind` | `{ target, memoryIds }` | `{ ok, bindings }` |

## 四、会话列表与标题（已验证）

- 扫描 `~/.dsh/sessions/<工作区编码>/session-<uuid>/session.v4.jsonl.zstd`。
- Node 26 自带 `zlib.zstdDecompressSync`；解压后取首行 header（id/cwd/createdAt）+ **最后一条** `session/title` 事件的 `data.title`。
- 按文件 `mtime+size` 缓存；大文件（>32MB）只读前 8MB 取首个标题并标注可能非最新。
- 展示名：title → 首条用户消息截断 → 短 id。

## 五、注入逻辑（`agent/pre-step`，`prepend: true`）

1. 跳过子代理会话。
2. 读 `session:<id>` 绑定；空 → `next()`。
3. 合并记忆正文；`sha256(text)` 与 `stateOf(agent.session).injectedHash` 相同则不注入。
4. 注入 `createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'memory-constraint', form: 'instructions' } })`，更新 hash。
5. 全程 try/catch，失败不影响请求。

## 六、阶段拆分

| 阶段 | 内容 | 验收 |
|---|---|---|
| 6 | `lib/sessions.js`：扫描 + 标题提取 + 缓存 + 单测 | 单测通过；实际列出全部会话且标题正确 |
| 7 | 存储 v2 + 记忆/绑定 API | curl 增删改查通过；重启数据保留；v1 迁移无损 |
| 8 | 注入通道（pre-step + projection 去重 + 开关） | 绑定后新会话能复述记忆；未绑定会话答没有 |
| 9 | 面板 UI（会话 Tab + 记忆库 Tab + 绑定编辑） | 点选绑定 → 徽标变化；保存后生效；解绑消失 |
| 10 | 打磨（locale、README、边界、验收） | 视觉一致；文档更新；阶段 8/9 用例全过 |

## 七、边界

- 注入约束力弱于真实用户输入；硬规则仍应写入 AGENTS.md。
- 标题读取用户改名后的新标题（`source.kind = 'user'`）。
- 会话删除后绑定保留并标注「会话不存在」，不自动扩散。
