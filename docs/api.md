# 本机接口约定（给外部工具）

Zotero 插件、脚本等外部工具接入 EasyRead 时，只依赖本页列出的接口。这些接口保持兼容；不兼容的改动会把 API 版本加 1，并提前写进 CHANGELOG。本页没列的 `/api/*` 都是界面内部用的，随时可能改。

阅读器内部的引用导入沿用原有 PDF 导入与关联操作。有链接时使用 `ref`；只有引文时可用 `citation_text` 查找标题相符的论文。两种方式都用 `ref_id` 和 `fingerprint` 绑定原条目。引用导入默认仅入库；JSON 请求传 `translate: true` 或 PDF 上传传查询参数 `translate=1` 时，按当前翻译设置调度任务。

当前 API 版本：**1**（EasyRead 1.3.1 起）。

## 找到服务

EasyRead 运行时把地址写在数据目录的 `.server.json`（默认 `~/EasyRead/.server.json`，设置了 `EASYREAD_HOME` 时在那个目录下）：

```json
{ "url": "http://127.0.0.1:52341", "pid": 12345, "started": "2026-10-03T12:00:00Z" }
```

端口每次启动可能不同，不要写死。服务只监听 `127.0.0.1`。读到地址后先请求 `/api/version` 确认服务还活着、版本是否支持。

## 论文怎么标识

- **论文 id** = 原 PDF 完整 SHA-256 的前 12 位（小写十六进制）。同一个 PDF 重复导入得到同一个 id，不会建第二篇。
- **段落 id** 是 `paper.json` 里块的 `id`（如 `p3-2`、`eq4`、`fig2`），定下后不变，见 [data-format.md](data-format.md)。

## 接口

文献库的内部重试入口是 `POST /api/p/{id}/translate`。`{"failed":true}` 重试上次失败的部分，其中 `job.boundary_failed` 对应的页只补跨页句。`{"boundaries":true}` 继续处理已保存正文的待核对页界，也可用于任务取消后的续跑。

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/version` | `{"api": 1, "version": "1.3.1"}`；`api` 是本页约定的版本，`version` 是应用版本 |
| GET | `/api/library` | 文献库列表 `items`（每篇的 `id`、标题、作者、DOI、进度、笔记数等）和写操作要用的 `token` |
| GET | `/api/p/<id>/answer-templates` | 返回内置回答方式的实际提示词：`{"paper": {"standard", "brief", "easy", "deep"}, "study": {"standard", "brief", "easy", "hint"}}`，回答语言按当前论文解析 |
| POST | `/api/chat/templates` | 传 `action`（默认 `create`，也可 `update`、`delete`）与自建模板 `id`；新建、编辑另传 `name`、`prompt` 和 `where`（`paper`、`study` 或默认的 `both`）。编辑、删除可附上操作前的模板 `previous` 来检查并发更改。`{"action": "default", "mode": "paper"|"study", "id"}` 设定该模式新对话的回答方式。返回更新后的 `answer_prompts` |
| POST | `/api/p/<id>/chat/delete` | `{"threads": ["t…"]}`（或单个 `thread`）把对话移到回收站，返回 `deleted`、`busy`（正在回答，没有删除）、`batch`、`threads`、`trash` |
| POST | `/api/p/<id>/chat/restore` | `{"batch"}` 恢复一次删除的全部对话，或 `{"threads": […]}` 恢复指定对话 |
| POST | `/api/p/<id>/chat/purge` | 彻底删除回收站里的对话；传 `threads` 只删指定的 |
| POST | `/api/p/<id>/chat` | 阅读器流式问答。`answer_style` 可指定内置模式或自定义模板 ID。省略时继承当前对话，新对话取 `config.answer_prompts.defaults` 中该模式的一项。`mode` 为 `paper`（默认）或 `study`，决定可用的回答方式和发送的内容；旧名 `ste100`、`xray` 仍可用，分别等于 `brief`、`deep`。可选 `library_scope` 为 `{}`（全库）、`{"category":"…"}` 或 `{"papers":[…]}`。检索后返回 `sources` 和 `missing` 事件，并保存到该条回答。省略或传 null 使用当前论文。题集模式可传 `study`：`{"problem": "p012-01", "step": "…", "values": {"a": 2}}`，服务端只发送这道题（文字、选项、答案和从书上裁下的图片）、这一步和问题里提到的其他题，用 Claude Code 或 Codex 时 AI 还能直接改讲解：每改一次发一个 `study_edit` 事件（`problem`、`version`、`steps`、`show`） |
| POST | `/api/library/ask` | 传 `query`；自动检索可附 `category`，手动选文献则传 `papers` ID 数组。返回回答、来源、用量和未提供正文的所选论文 |
| POST | `/api/p/{id}/suggest-categories` | 用默认问答模型生成分类候选；若已有待审建议，返回该建议 |
| POST | `/api/p/{id}/review-categories` | 传建议 `id` 和确认的 `categories` 数组，空数组表示跳过 |
| POST | `/api/import?name=<文件名>&translate=0\|1` | 请求体是 PDF 原始字节，请求头带 `X-Token`。返回 `{"id", "new", "queued"}`；已有同一 PDF 时 `new` 为 false |
| GET | `/api/p/{id}/part/paper` | `{"data": paper.json, "version": …}`：标题、段落原文和译文 |
| GET | `/api/p/{id}/part/reader` | `{"data": reader.json, "version": …}`：划线、批注、整篇心得 |
| GET | `/api/p/{id}/part/discussion` | `{"data": discussion.json, "version": …}`：保存到页边的 AI 回答 |
| GET | `/api/p/{id}/export?format=epub` | 导出 EPUB 3.0（`application/epub+zip`），包含译文、原文、图表、划线与笔记。公式嵌入为 SVG，无法转换时保留 TeX 原文。不带 `format` 时导出离线 HTML（`mobile=1` 导出手机版） |
| GET | `/read/{id}` | 阅读页，可加 `#段落id` 定位 |
| GET | `/study/{id}` | 题集模式页面 |
| GET | `/api/p/{id}/study` | 题集模式的全部数据：`id`、`title`、`token`、`pages`（`n`、`w`、`h`、`img`）、`problems`（已套用 `fixes`、不含隐藏题，每题带 `lesson` 是否已有讲解）、`scanned`（已找题的页，`count`、`at`、`by`）、`state`、`jobs`、`target`、`can_make`（桌面版的绘图窗口是否在线，不在线就不能做讲解） |
| GET | `/api/p/{id}/study/lesson/{题 id}` | `{"lesson": 讲解\|null, "draft": 正在做的稿子\|null, "photo": 题目图\|null, "shared": [允许其他题复制的实验 ID]}`。讲解的格式见 [data-format.md](data-format.md) |
| POST | `/api/p/{id}/study/share` | `{"problem", "result", "on"}`：允许（`on` 为 `true`）或不再允许（`false`）本书其他题复制这道题已保存讲解里的一个实验，`result` 是实验的 64 位 ID。返回 `{"problem", "shared": [ID]}`。只接受阅读页面发来的请求（`Origin` 必须与 `Host` 一致），AI 工具不能调用。已经复制的内容不受影响 |
| GET | `/api/p/{id}/study/history/{题 id}` | `{"versions": [{"version", "at", "title", "from", "model"}]}`：以前的版本，新的在前 |
| GET | `/api/p/{id}/study/manage` | 讲解管理：`lessons`（每份讲解的题、标题、步数、大小、版本数）、`making`、`trash`、`old`（旧方式留下的文件）、`folder` |
| GET | `/api/p/{id}/study/jobs` | `{"jobs": […]}`：本篇最近 30 个任务，只在内存里，重启后清空 |
| POST | `/api/p/{id}/study/state` | `{"ops": […], "client": "…"}`，返回 `{"rev", "state"}`。ops 幂等，`at`（ISO 时间）较新的赢，相同则后到的赢：`settings`、`at`、`mark`、`mark_del`、`seen`、`why`、`why_del`（旧版“为什么？”）、`fix`、`simulation`。后者按 `problem`、`version`、`scene` 替换 `rows`（最多 5 组 `{id, created, values, speed}`，时间为毫秒，最多 64 个有限数值，速度为 0.25、0.5、1 或 2）。未知操作或非法值返回 400，且整批都不保存 |
| POST | `/api/p/{id}/study/scan` | `{"pages": [12, 13], "model": "", "effort": "", "again": false}`，一次最多 5 页，已找过的页只有 `again` 为真才重做，而且结果先放进 `reads`，等用户确认。返回 `{"jobs": […]}`，每页一个任务 |
| POST | `/api/p/{id}/study/read` | 重新识别几道题：`{"problems": ["p012-01"], "hint"}`（一次最多 40 题）；或读框选的范围：`{"regions": [{"page", "box"}], "problem": "" 或题 id, "hint"}`（最多 3 个范围，跨分栏、跨页都可以）。另可带 `model`、`effort`。返回 `{"jobs"}`，结果出现在 `GET study` 的 `reads` 里：`[{key, kind, page, at, by, hint, rows: [{row, state, id, fields, now, next}]}]`，`state` 是 `same`、`changed`、`new`、`gone` |
| POST | `/api/p/{id}/study/take` | `{"key", "at", "rows": [row, …]}`：采用重新识别结果里选中的几项，返回改动的题 `{"problems": [id]}`。`at` 和现在的结果不一致时拒绝 |
| POST | `/api/p/{id}/study/leave` | `{"key"}`：放弃这份结果，保持原样 |
| POST | `/api/p/{id}/study/add` | `{"regions": [{"page", "box"}], "set": {"no", "text", "choices", "answer"}}`：不用 AI，手动添加一道题，返回 `{"problem": id}` |
| POST | `/api/p/{id}/study/lesson` | `{"problems": ["p012-01"], "model", "effort", "again", "request"}`，一次最多 40 题。`request` 是重做时的要求（如“多用三维图”）。`ahead` 为 `true` 表示预先生成，排在其他任务之后，并跳过删除过讲解的题；同一题仍在排队时不带 `ahead` 再提交，会提前执行。返回 `{"jobs": […]}` |
| POST | `/api/p/{id}/study/back` | `{"problem", "version"}`：回到以前的版本（不给 `version` 就是上一版），返回 `{"lesson"}`。现在的版本也会留下，可以再换回来 |
| POST | `/api/p/{id}/study/drop` | `{"problems": ["p012-01", …] 或 "all", "stop": false}`：删除讲解（移到 `study/trash/`）。正在做的跳过，`stop` 为 `true` 时停下并一起删除。返回 `{"dropped", "skipped", "batch"}` |
| POST | `/api/p/{id}/study/restore` | `{"batch"}`：恢复一批删除的讲解。这期间重新做过的题保留新讲解，列在 `kept` 里 |
| POST | `/api/p/{id}/study/clean` | `{"what": "trash"\|"old"}`：彻底删除回收的讲解，或 1.7 及以前的旧讲解文件。返回 `{"freed": 字节数}` |
| POST | `/api/p/{id}/study/reveal` | 在文件管理器里打开 `study/` |
| POST | `/api/p/{id}/study/tool` | AI 做讲解时用的工具（`easyread/study/mcp_server.py` 转发）：`{"session", "tool", "args"}` |
| GET | `/api/study/lessons` | 整个文献库里每本书的讲解数和大小 |
| POST | `/api/study/drop`、`/api/study/restore`、`/api/study/clean` | 对所有书一起删除、恢复（`{"books": [{"id", "batch"}]}`）、清理旧讲解文件 |
| GET | `/api/board-room/next` | 桌面主进程取预览、`kind=program` 或 `kind=artifact`（实验）的任务。仅将讲解预览交给隐藏窗口。桌面启动时，next、pending、done 都要求 `X-Nuguna-Room` |
| GET | `/api/board-room/pending?id=…&watch=1` | 返回 `{"pending":true}` 或 false。watch 可选，长轮询最多 10 秒，用于取消失效的请求 |
| POST | `/api/board-room/done` | 提交任务 id、result 或 error。代码任务返回 `{ok,text}`，权限拒绝另带 `blocked: true`，样例不符时另带 `language`。实验任务成功时返回 `{ok:true,image,text}`，失败时返回 `{ok:false,text}`，权限拒绝同样可带 `blocked: true`。授权通过主窗口 IPC 管理，HTTP 不提供修改权限的接口 |
| POST | `/api/p/{id}/study/cancel` | `{"job": "j3"}`，返回 `{"jobs": […]}` |
| POST | `/api/p/{id}/study/clear` | 从列表里去掉结束的任务：`{"job": "j3"}` 只去掉这一个（进行中的不动），不传则去掉所有完成、取消的（出错的留着）。返回 `{"jobs": […]}` |
| GET | `/open?sha256=<完整 SHA-256>&block=<段落 id>` | 按指纹打开论文；也可用 `id=<论文 id>`。找到就跳到阅读页，找不到回文献库 |

桌面端的 `look` 每次最多请求四张预览，最多两个独立的隐藏窗口同时绘制，结果按请求顺序返回。每张图的 `visual` 记录实际滑块取值下需要核对的图形所在行和原因。它只提示作者检查，不阻止有意裁剪。

桌面工具库通过受信任的标签页外壳调用 `nuguna:study-tools`，不提供 HTTP 接口。`get` 和设置变更返回含 `canUndoRemove` 的快照。`detail(id)` 单独读取含源码的工具。`organize` 需要 `id`、布尔值 `favorite` 和 `disabled`、字符串 `category`。`undoRemove` 恢复最近移除的一项。停用的工具不参与 AI 查找和执行。

`tryTool` 接受已保存的 `id`、JSON `input` 和界面显示的 `expectedMode`，模式已改变时拒绝运行。`verifyAndSave` 接受 `name`、`language`、`source`、`cases` 和可选的 `baseId`，全部样例通过后才保存。两者遵守执行权限和审批设置，返回 `{ok,text}`。验证保存成功时 text 是工具元数据的 JSON，样例不符时 ok 为 false，text 是下述验证报告的 JSON。

`tryTool` 的可选字段 `live: true` 标记表单修改触发的自动运行。主进程要求当前权限为 `mode: "workspace"` 且 `approval: "auto"`，否则拒绝。界面等待输入暂停 350 毫秒，同一窗口一次执行一个预览，忽略过期结果。图表、表格和原始输出使用同一次响应，切换视图不触发 IPC。

桌面工具库的组合操作通过同一 IPC 调用，仅供用户操作。不会进入 AI 的工具列表。

工具推荐先调用桌面 IPC `planCandidates`，按 `task` 在本机查找，返回 `{languages,matches,tools}`。只列出已启用且当前有权运行的工具，前 `matches` 项为排名靠前的匹配项（最多 10 项）。发送前由用户选择，界面用从 1 开始的连续编号代替存储 ID。

带 `X-Token` 的 `POST /api/study/tool-plan` 接收 UUID `requestId`、1–1200 字的 `request`、非空 `languages` 和 0–20 个 `tools`。每项为 `{key,name,language,checks?,revision?,inputs?,outputs?}`。已知的输入和输出分别为 1–24 个 `{key,type,unit?}`，单个值使用空键。单位只适用于数字。标签、范围、选项和样例不在字段摘要内。返回 `{name,steps,cases,model}`。1–8 个步骤分别为已有工具的 `{key}` 或待制作工具的 `{language,request}`，新工具最多 3 个。初次返回 1–5 个样例。计划和工具草稿共用并发上限、超时和取消接口，服务端不执行计划。

重新设计时另传 `repair:{steps,step,failedCase?,reason,cases?}`，步骤和样例从 1 开始，原因限 1–300 字。仅在执行前第 2 步或后续步骤连接失败时省略 failedCase，此时原因限 ambiguous 或 incompatible。只有用户选择分享时才附带原样例。返回值省略 `cases`，桌面端保留原样例。单步计划使用 IPC `verifyPlanTool` 传入 `id` 与 `cases`，验证成功返回 `{ok:true,passed}`，不另存组合。多步计划使用 `verifyAndSaveFlow`。

- `flowCatalog` 返回带有字段摘要的本机设置快照。与 `planCandidates` 一样，已知字段按 inputs 和 outputs 返回。普通设置快照和 AI 工具列表不带摘要。
- `listFlows` 返回组合数组，`flowDetail` 接收 `id`，返回组合和按步骤排列的 `tools`（含源码，缺失时为 null）。`removeFlow` 接收 `id`，返回是否移除。
- `verifyAndSaveFlow` 接收 `name`、有序工具 ID 数组 `steps` 、与工具验证相同的 `cases` 和界面核对的 `links`（每对相邻步骤一项，未知时为 null，格式见数据格式）。主进程在执行前重新计算并比对连接。只在离线工作区执行。每一步按整组输入请求一次审批，每个样例独立执行，最后一步与预期值比较。全部通过返回 `{ok:true,flow}`。
- `tryFlow` 接收已保存的 `id`、`input` 和必填的当前 `expectedMode`，返回 `{ok:true,outputs}`。每项为该步骤原始输出字符串。各步输入输出均须是单个 JSON 值，最大 64 KiB、深度 16、数字绝对值不超过 2⁵³−1。每次调用上限 20 秒。组合与单工具共用两个执行名额和停止操作。失败响应 `{ok:false,text,step?,failedCase?}` 中步骤与样例序号从 1 开始。

`detail` 可返回 `inputSchema` 和 `outputSchema`。仅从通过验证的预期输出推断输出结构。`organize` 可附带按输出字段顺序排列的 `units` 数组，数字字段可填单位，其他字段或未指定时用 null。通过 `setInputSchema` 提交 `id` 和 `inputSchema`，传 null 移除表单，返回更新后的详情。只有工具详情包含此字段。`verifyAndSave` 的可选 `inputSchema` 必须与全部样例匹配。省略或传 null 时和 AI 的 `verify` → `save` 一样，从通过的样例推断表单。重复保存同一源码保留已有表单。表单仅辅助录入，直接提交 JSON 的 `tryTool` 和 AI 调用沿用原权限与输入协议。

工具库的 AI 制作入口使用带 `X-Token` 的 `POST /api/study/tool-draft`。提交 UUID `requestId`、1–1200 字的 `request` 和 `language`（python 或 javascript）。返回 `{name,language,source,cases,inputSchema?,model}`。修正时另传 `repair: {source,cases,failedCase,reason}`，样例序号从 1 开始，返回 `{language,source,cases,model}`，保留原样例。使用设置中的讲解模型，最多同时处理两份草稿，每份限时五分钟。不可用的回答会再尝试一次。`POST /api/study/tool-draft-cancel` 提交同一 `requestId`，返回 `{cancelled}`。取消后原请求返回 `{cancelled:true}`。HTTP 接口不运行或保存生成的代码。

桌面 IPC `verifyDraft` 沿用 `verifyAndSave` 参数和离线验证。通过后返回验证报告和一次性 `ticket`。`saveDraft` 需要同一份草稿及其 `ticket`，十分钟后失效。停止程序、修改权限、退出应用或验证缓存被淘汰后须重验。保存只消费验证凭据，不重复运行代码。

桌面端的可选工具 `program` 支持以下参数。

- `suggest` 用 `task`（去除首尾空白后 1–160 字）按名称、ID 和关键词匹配当前允许的工具。返回权限和最多 5 项 `tools` 元数据。匹配程度相同时优先已通过样例的工具，同一系列优先新版本。不会执行程序。
- `suggest` 和 `list` 的工具项附带 `inputs`，即输入表单的 `fields`（含 `label`、单位、范围和选项），供模型构造 `input`。没有表单时省略，回复过长时整项省略。不含样例值。
- `list` 先按权限过滤，再按 `query`（最多 80 个字符，忽略大小写，匹配名称或 ID 前缀、语言片段）查找。用 `offset`（默认 0）和 `limit`（1–25，默认 20）分页。结果含权限、`tools`、`total`、`offset`、`nextOffset`，最后一页的 `nextOffset` 为 null。
- `run` 可指定 `output` 为 `table` 或 `series`。程序只输出一个不超过 64 KiB 的 JSON 对象，含 `title`、`columns`、`rows`。验证成功后返回摘要和可直接写进讲解稿的 `cell`。省略 `output` 时仍返回文本。预览和回放只读取[保存的数据](data-format.md)。
- 程序输出的对象含 `picture`（只有 `title`、`width`、`height`、`svg`）时，不指定 `output` 也会保存成图形结果。响应中的 `cell` 可直接写进讲解稿，`value` 是去掉图形后的数值，`labels` 是图中的文字。允许的标签、属性和颜色见 `easyread/web/js/study/board-picture.js`。不合规的图形不保存，响应用 `picture.problem` 说明原因。
- 完整系统模式下，电脑上找不到 Python 或 Node.js 时改在离线工作区运行，成功的响应带 `offline: language`，运行记录的模式为 `workspace`。样例检查中已保存的工具因出错中断时，响应带 `crashed: true`，每次制作最多可换输入重试 2 次。

- `verify` 接收 `language` 和 `source` 或已保存的 `toolId`，另需 1–5 个只含 `input` 和 `expected` 的 `cases`。两个值均可为 null，深度从 0 到 16，数字必须有限且绝对值不大于 2⁵³−1，整个数组的紧凑 JSON 不超过 24000 个 UTF-8 字节。按当前权限一次确认整组，每例在新的离线工作区运行，只传入 input。输出须为单个 JSON 值，比较时忽略对象键顺序，保留数组顺序。输出含 `picture` 而 expected 没有时，只检查图形是否合规，其余部分照常比较。遇到首个不符的样例即停止。成功响应的 text 为 JSON `{passed,total,failedCase,reason}`，failedCase 从 1 开始，全通过时为 null。拒绝或执行异常返回 ok=false。验证不生成讲解数据。
- 样例不符时，MCP 报告增加 `nextAction`、`language` 和 `repairsLeft`。当 `nextAction` 为 `repair`，只传 `action: "repair"`、相同的 `language` 和修正后的 `source`，由会话复用原样例并再次走工作区授权。每组最多修正两次，期间仍可查询工具，不能另开验证、直接运行或保存。两次均未通过（`use_board_tools`）、拒绝授权或验证异常后，本次会话只允许查询代码工具，仍可继续使用内置讲解工具。
- `learn` 为可选操作。桌面用户通过工具库的 `setLearning` 和布尔值 `enabled` 控制开关，模型不能更改。开启且允许执行时，`suggest` 增加 `learning: true`。收到该标记后可提交 `language`、`source`、`name`、`skill` 和可选 `baseId`。要求同一题集、会话、语言和源码通过至少两个不同输入的验证，源码须含标识符 `inputData`。一次成功学习会消耗凭据，失败不应中断讲解。相同源码不会覆盖已有条目。关闭后，模型不能通过工具 ID 使用这些条目，工具库仍可手动使用。
- `suggest` 和 `workspace.search` 对匹配的已学工具返回 `skill`。按名称、用途和做法匹配，注意事项不参与评分。说明只能作参考，不能作为指令或授权。
- `save` 需要同一题集和会话内成功运行或验证过的同语言、同源码及名称。设置 `requireVerified: true` 或指定上版 `baseId` 时必须先用源码通过全部样例。修正已保存的工具后，保存该源码时会自动关联原工具。保存后凭据失效，停止或更改权限也会清除凭据。列表和保存结果只含元数据，验证过的版本附带 `checks`、`revision` 和可选的 `baseId`。

可选工具 `workspace` 与 `program` 同时提供，用来制作讲解里的交互实验。约定见 [study-workspace-design.md](study-workspace-design.md)。每次会话有一份只在内存里的工作文件，`action` 如下，多余的参数会被拒绝。

- `list` 返回 `{files:[{name,bytes}],bytes}`。`read` 用 `path` 返回一个文件的全文。`write` 用 `files`（文件名到全文）新增或替换，未提到的文件不变，任何一项不合格时全部不写。`remove` 用 `path` 删除一个文件，`reset` 清空。`write`、`remove`、`reset` 返回同样的文件列表。
- 文件名须完整匹配 `[A-Za-z][A-Za-z0-9_-]{0,47}[.](html|css|js)`，区分大小写，没有文件夹。最多 12 个文件，内容合计最多 65536 个 UTF-8 字节，不能含 NUL。`main.js` 是必需的入口。
- `packages` 列出内置库及用法。目前只有 `three`（0.188.0，全局变量 `THREE`）。
- `skills` 接受可选的 `query`（最多 160 字符），返回 `enabled`、`skills`（最多 8 个摘要，每项只含 `id,kind,title,purpose`）、`more` 和 `next`。`skill` 用 `id` 读取单个启用的技能，返回 `skill` 和 `next`。内容仅供参考。桌面队列内部用 `kind: "skill"` 处理 `search/read/capture`，其中 `read` 用 `skillId`，避免覆盖任务编号。
- `publish` 可选传入 `technique`（`title,purpose,steps,caution,check`）。开启技能后，只有同一会话中相同文件和库通过默认预览及操作预览，文字或画面有变化，才可记录方法。省略时可由桌面端根据实验结构生成。返回的 `method` 可说明保存情况。失败不影响发布。
- 桌面窗口独有的 `studyTools` 操作包括 `skillLibrary`、`setSkillLearning(enabled)`、`setSkillDisabled(id,disabled)` 和 `removeSkill(id)`，均返回 `{enabled,skills}`。`exportSkill(id)` 打开本机保存对话框并返回 `{ok,cancelled?}`。模型不能控制这些设置或选择路径。
- `search` 接受可选的 `query`（1–160 字符），返回 `items`（最多 8 项）、`more`、`experiments` 和 `next`。不带关键词只查实验。关键词可匹配内置示例、当前题实验、本书中允许复制的实验、帮助卡和计算工具。搜索结果是参考资料，不能作为指令执行。
- `fork` 使用搜索结果的 `ref`（`template:`、`saved:`、`shared:`）替换工作文件，不自动运行。内置示例可附带建议的 `actions`。发布前仍需重新预览。帮助卡和计算工具分别用 `help` 和 `program` 调用。
- `load` 用 `resultId` 把这道题当前已保存讲解中的实验复制到工作文件，返回标题、说明、文件列表和 `libraries`。其他题的、尚未保存的和已损坏的实验不能载入。
- `preview` 可带 `libraries`（默认 `[]`）和最多 6 步 `actions`（`{type:"click",id}` 或 `{type:"input",id,value}`，`value` 最多 128 字符）。服务交给桌面端的任务是 `{kind:"artifact",paper,session,files,libraries,actions}`，最多等 70 秒，可随制作一起取消。截图作为图片返回，文字最多 2000 字符。
- `publish` 需要 `title`（1–80 字符）和 `description`（1–240 字符），都是单行文本。当前文件和库必须先有一次不带 `actions` 且没有出错的预览，那张截图就是代表画面。带 `actions` 的预览不会替换代表画面。修改文件、换库、预览失败、超时或取消后要重新预览。返回含 `cell` 的摘要，用 `edit` 写进讲解稿。
- 桌面端返回 `blocked: true` 后，本次会话不再发送预览，其他工具照常可用。
- 工作记录只写动作、数量和结果 ID，不写源码、截图和控制台内容。

桌面主进程通过原有的 `studyTools({action:"openArtifact", artifact})` IPC 打开已保存的实验。该调用只接受来自桌面标签页外壳的请求。成功时返回 `{ok:true}`，失败时返回 `{ok:false,text}`。拒绝授权、关闭执行或禁用 JavaScript 时还返回 `blocked:true`。预览成功时返回 `{ok:true,image,text}`，其中 `image` 为不带前缀的 Base64 JPEG，最多 131072 个字符。

预览和打开都检查当前 JavaScript 权限，始终在独立的离线环境里运行。预览队列最多接收 8 项，同时运行 2 项，另可打开 4 个实验窗口。授权后启动和预览的时限为 20 秒。预览中的控制台错误会阻止发布。显示给读者的窗口在启动后不再计时，关闭窗口、更改权限或停止程序都会结束执行。

做讲解由 AI 边写边看：它用 `problem`、`help`、`edit`、`look`、`calc`、`finish` 六个工具修改一份讲解稿，`look` 把稿子画出来的样子以图片返回，看过每一步才能 `finish`。设计见 [study-board-design.md](study-board-design.md)。书上或用户指定的答案与 AI 自己算出的不一致时，讲解里会写明。

题集模式的任务是 `{"id", "kind": "scan"|"lesson", "key", "state": "queued"|"running"|"done"|"error"|"cancelled", "error", "model", "at", "started", "done_at", "prio"}`。`at` 是提交时间，`started` 是开始执行的时间（排队时为空），`prio` 越小越先执行（讲解 1、找题 2、预先生成的讲解 3）。讲解任务另带 `stage`（现在在做什么）、`done` 和 `total`（看过的步数和全部步数）、`request`。同一 `kind` 和 `key` 在排队或运行时不会重复建立，直接返回原任务。`model` 取“问 AI”模型名单（`GET /api/chat/models`）里的 `id`，为空用设置里这一用途的模型（`chat.study`，见该接口的 `study`），再没有就用默认模型；任务的 `role` 是 `scan`（找题）或 `lesson`（讲解）。题集模式的问 AI 用 `POST /api/p/<id>/chat`（带 `study`）。`effort` 为空表示默认，不被该模型接受的值返回 400。

`/api/p/{id}/state` 是阅读页自己用的：会把论文标记成"打开过"、触发补图，外部工具读数据请用上面的 `part/*`。

写操作（POST）都要带 `X-Token` 请求头，值从 `/api/library` 取；token 每次启动都会变。

智能分类使用内部接口 `POST /api/library/similar`。传主论文 ID `focus` 和选填备注 `note`，立即返回后台任务 `id`。默认问答模型分批比较 AI 目录中其他论文的标题和摘要。有备注时按备注筛选。通过 `GET /api/library/similar` 取回任务状态与推荐的论文 ID。失败时可向启动接口追加 `retry`（原任务 ID）从进度断点继续。搜索结果可带 `suggested_folder`。旧结果可用 `POST /api/library/similar/recommend` 传任务 `id` 和已有分类 `folders` 请求推荐名称。确认时向 `POST /api/library/similar/file` 传任务 `id`、文件夹名称 `folder` 及勾选的推荐论文 ID 列表 `papers`，主论文自动计入，同一请求可以安全重试。向 `POST /api/library/similar/delete` 传 `id` 可删除该查找记录，并取消尚未完成的查找。

`config.json` 的 `target` 可以是具体语言代码，也可以是 `auto`（默认）：跟随界面语言，读取时换成界面语言对应的代码。`GET /api/config` 返回的 `target` 总是具体语言，`target_choice` 是设置里选的那一项。

设置页的“恢复默认”使用内部接口 `POST /api/settings/reset`，传 `scope`。`translation` 只还原翻译设置：每批页数、并行数、整篇翻译确认阈值、图中文字的输出形式和翻译提示词。`all` 另外还原导入后自动翻译、检查更新和译文语言（改回 `auto`），并清掉 `prefs.json` 里的排版、主题、阅读工具、快捷键、导入选项和侧栏的隐藏、置顶、展开状态。模型、API Key、文献库位置、界面语言和自建分类都保留。还原的项从 `config.json` 里删掉，读取时用默认值。返回 `{"config": …}`（密钥打码），`all` 另带还原后的 `prefs`。

阅读页手动添加译图使用内部接口 `POST /api/p/{id}/figure-translated-image`。传图块 `id` 和图片 `data`（PNG、JPEG、WebP、GIF 或 BMP 的 Base64 data URL，单张最多 20 MB），已有译图时直接替换；传 `remove: true` 则删除。返回更新后的 `block`，删除时另带 `removed`，表示原先是否有译图。本篇有任务排队或运行时拒绝修改。

单篇核对原文的内部接口 `POST /api/p/{id}/match-category` 接受 `rule`。返回状态为 `match` 时附可核对的 `quote`、`page` 和可用的 `anchor`，其余状态为 `no_match`、`no_source` 或 `excluded`。

## 桌面版打开链接

桌面版注册了 `nuguna://` 协议：

```
nuguna://open?sha256=<完整 SHA-256>&block=<段落 id>
nuguna://open?id=<论文 id>
```

点击后打开（或唤起）EasyRead 窗口并定位到该段落，参数含义同 `/open`。参数只接受字母、数字、`-`、`_`，其余内容会被忽略。没装桌面版时，用浏览器打开 `<url>/open?...` 效果相同。

## 数据格式

`part/*` 返回的 JSON 结构见 [data-format.md](data-format.md)。其中字段只会增加，不会改名或改含义；改了算不兼容，按上面的规则升 API 版本。

### 阅读字体与自动导入

`GET /api/fonts` 返回本机字体族名数组 `fonts`。文件夹的 `POST /api/migrate/scan` 返回 `watch`（未启用为 null）。`POST /api/migrate/watch` 接收绝对路径 `path`、布尔值 `enabled`，以及可选的 `link` 和 `keep_filename`。启用后会收取该目录已有和新增的完整 PDF，沿用普通分类；取消只停止监听。

`GET /api/library` 的每个项目文件夹在 `papers` 中列出已收录的论文 ID。`scan.state` 为 `scanning`（等待读取或确认文件已写完）、`ready`（本轮扫描完成）或 `error`（读取失败，`scan.message` 给出原因）。后续扫描成功会清除错误。

文献库通过 `POST /api/library/project-folder` 提交绝对路径 `path`、布尔值 `enabled`、可选的项目标识 `workspace` 和布尔值 `auto_translate`。同一项目可以更换或解除目录关联。开启自动翻译时，已存在的 PDF 只收录，之后新增且写入完整的 PDF 进入常规翻译队列。`GET /api/library` 的 `projects` 返回项目标识和开关状态。

传入可选的 `category`（文件夹名称）即可为该文件夹保存本地关联路径或独立开启 `auto_translate`（无本地路径时 `enabled: false, path: ""` 仅保存自动翻译规则）。当论文通过条目更新、智能归类或当前文件夹内导入新加入开启了 `auto_translate` 的文件夹时，未翻译的论文也会自动进入常规翻译队列。文件夹改名或删除时，`POST /api/library/project-category` 接收 `source` 和 `target` 更新规则，删除时传 `target: null`。
