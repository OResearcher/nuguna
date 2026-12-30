# 数据格式

## paper.json

```json
{
  "schema": 2,
  "meta": {
    "title_zh": "给评测加上误差条：语言模型评测的统计学方法",
    "short_zh": "给评测加上误差条",
    "title_en": "Adding Error Bars to Evals: ...",
    "authors": "Evan Miller", "affiliation": "Anthropic",
    "date": "2024 年 11 月 4 日", "arxiv": "arXiv:2411.00640v1 [stat.AP]",
    "pdf": "source.pdf", "source_sha256": "…", "pages": [{"n": 1, "w": 612, "h": 792, "img": "pages/page-001.webp"}]
  },
  "translation": { "scope": "全文", "done_pages": [1, 2, 3], "note": "参考文献保留原文" },
  "glossary": [{ "en": "standard error", "zh": "标准误", "note": "可选" }],
  "references": [{ "id": "1", "text": "原文条目", "page": 12 }],
  "blocks": [ … ]
}
```

`translation.en_pages`：用“只读原文”整理过、还没翻译的页（这些页的块只有 `en`，没有 `zh`；页面直接排英文）。翻译它们时就地补 `zh`，块 id 不变，补齐的页从 `en_pages` 去掉。`done_pages` 包含这些页。

`meta.pages`、`page_count`、`source_sha256`、`pdf` 由导入时写，不要手改。文献库页里改的标题、作者等存在 `item.json` 的 `meta_override`，不改 paper.json。

网页文章使用 `meta.source_type = "web"`。`meta.url` 保存导入链接，可选的 `meta.live_url` 保存交互阅读加载的最终网页地址。`meta.interactive = true` 表示使用交互模式导入或在导入时检测到了网页控件。旧条目没有 `live_url` 时，桌面阅读器用 `meta.url` 打开公开 HTTPS 网页。交互阅读和快照共用正文块中的 `web_runs` 译文。可选的 `paper.web_visible[target]` 保存补译的画面文字，由原文映射到译文。桌面版的离线交互资源按文章保存在 Electron 用户目录的 `OfflineWeb`，文件清单记录原 URL、响应头和内容哈希。

`references` 的 `id` 通常是论文的引用键：编号式列表是编号（`"13"`），作者-年份式是用连字符连接的姓和年份（如 `Jimenez-2024`、`Chen-Jiang-2025`、`Chen-2026a`），字母标签式是标签（`JYW+24`）。缺少引用键时按条目内容生成 ID。同一键有不同条目时，每条保留独立 ID，原键写在 `cite_key` 中，正文不跳转到有歧义的目标。`page` 是翻译时这条所在那批的第一页，条目按它排序。参考文献表仅显示编号式、字母标签式的原标签。

### 块

每块必须有唯一 `id`（后续讨论、笔记都锚在它上面，定下后不要改）、`type`、`page`（这块在原 PDF 从哪页开始）。

| type | 字段 | 说明 |
|---|---|---|
| `heading` | `level`(1/2)、`num`、`zh`、`en`、`appendix` | 章节标题。`num` 如 "2.1"、"A"；附录的标题加 `"appendix": true` |
| `para` | `zh`、`en`、`role`、`num`、`cont` | 段落。`role: "abstract"` 用摘要样式；`role: "footnote"` 是脚注，`role: "listing"`/`"algorithm"` 是带编号的代码清单/算法，`num` 是它们的原编号；`cont: true` 表示接着公式的半句（如 “其中 …”） |
| `list` | `ordered`、`items: [{zh, en}]` | 列表 |
| `math` | `tex`、`tag` | 行间公式。`tag` 是原文编号（"1"），无编号不写。多行用 `aligned` / `gathered` |
| `table` | `num`、`head: [[…]]`、`rows: [[…]]`、`align`、`caption_zh`、`caption_en`、`caption_pos` | 表格。单元格支持行内标记，`\n` 换行（第二行括号内容自动变灰，适合“均值\n(标准误)”）。第一列行标签每层缩进用两个前导空格。`align` 如 "lrrr" |
| `figure` | `num`、`src`、`box`、`image_en`、`image_zh`、`caption_zh`、`caption_en` | 图。`src` 是论文目录下的图片（如 `figures/crop-4-….webp`），留空时页面显示“图见原文第 N 页”。`box`、`image_*` 见下文“图：裁图和图内文字” |
| `references` | `zh`、`en` | 放参考文献列表的位置（内容取 `references`） |
| `note` | `zh` | 正文流里的“阅读批注（非原文）”。尽量不用，解释放 discussion.json |

可选 `box: [x0, y0, x1, y1]`（按页宽高归一化）手工指定原页高亮区域，覆盖自动定位。

图块可额外带 `translated_image: {src, source, target, image_en, image_zh}`，由图片编辑步骤写入，或由读者在阅读页手动上传（带 `manual: true` 与 `updated` 时间戳）。`src` 是生成的 WebP 相对路径；`source` 是原图路径；其余字段记录生成时的目标语言及图内文字。原图仍保存在块的 `src`，文字译文仍在块的 `image_zh`。自动生成时优先采用 `reader.json` 中的文字修订作为参考，不改写修订或原稿；只有记录与当前原图、语言及有效文字一致时，阅读页才显示自动生成的译图；否则显示原图和文字译文。手动上传的译图（`manual: true`）不受文字修订、重新裁图或目标语言变更影响，且非强制批量生成译图时默认保留不被覆盖；重新翻译所在页时，依次按图号、块 `id`、同页唯一的图转到新块，无法确定对应关系时不转移，图片文件留在 `figures/`；可通过 `POST /api/p/<id>/figure-translated-image` 上传、替换或删除（`remove: true`），删除后恢复显示原图与图内文字并清理不再被引用的译图文件。可用译图与原图沿用正文的单语／双语选择和双语顺序，不再展示图内文字译文；图注仍按正文设置显示。图片加载失败时恢复原图和文字兜底。生成失败不改变页面的翻译完成状态，失败原因写入 `job.log`。取消后不采用迟到结果，不自动重发图片请求。重新裁图或修改文字后，已有自动译图文件保留，但不再显示；可单独重新生成译图。

`config.json` 的 `figure_images.enabled` 开启译图，`provider` 默认为 `codex`，通过独立的 `codex exec` 调用内置生图，强制 ChatGPT 登录、忽略用户 API 配置，并移除子进程中的 API Key 环境变量。该步骤与仅返回文字的翻译调用分开；在临时目录接收并验证图片后，再由翻译流程写回文献库。`provider: "api"` 仅在用户主动选择图片 API 时使用，不作为 Codex 失败后的自动退路。

`POST /api/p/<id>/figure-images` 创建只处理图片的任务，提交和开始执行时均要求 `figure_images.enabled` 开启。阅读页从 `state/versions` 读取 `figure_images_enabled` 控制操作入口，设置保存后立即更新，其他标签页通过轮询同步；已有译图的展示不受此开关影响。省略 `ids` 时选取当前论文所有已有原图的图块；`ids: [块id, …]` 指定单张或多张图片，`force: true` 强制重做已有有效译图。任务沿用论文队列、互斥和取消功能，`job.type` 为 `figure-images`，`figure_ids` 保存选定范围，`image_failed` 按块 ID 记录失败原因，`done/total` 单位为张。本文入口默认补齐，单图入口默认强制重做。已在执行的译图任务遇到服务重启时标记中断，保留已保存的结果，等待用户手动补齐，避免未知远端结果被自动重复调用；尚未开始的排队任务可继续。

浮动体（表、图）放在正文第一次提到它的段落之后，`page` 仍写它实际所在页。

新增一批块（`easyread blocks ID --from 批次.json --done 4-6`）时可带 `"_after": "某块id"` 指定插入位置，否则追加到末尾；同 id 的块整块替换。

### 行内标记（zh、en、单元格、讨论正文通用）

- `$...$` 行内公式（KaTeX）；字面美元符写 `\$`
- `**粗体**`、`*斜体*`、`` `代码` ``
- `[7]`、`[2, 5]`、`[VSP+17]` 自动链到对应的参考文献；可唯一对应首位作者与年份时，`Smith et al., 2020` 也能跳转。条目缺失或对应不明确时保留原文。
- `[文字](#cite:键)`：作者-年份式、字母标签式的文献引用，由翻译的模型按原文写，键和参考文献条目的 `id` 同一个写法，例如 `[Jimenez 等人（2024）](#cite:Jimenez-2024)`。比对时不看大小写、标点和重音；对不上时按“第一作者-年份”找，只有一条才链。找不到只显示文字
- `[文字](#类型:编号)`：指向本文图、表、公式、章节、附录、算法、代码清单的链接，由翻译的模型按原文写在 en 和译文里，例如 `[图 3](#fig:3)`、`第 [2.1](#sec:2.1) 节`、`式 [(4)](#eq:4)`、`[附录 C.1](#sec:C.1)`、`[代码清单 3](#lst:3)`。类型 `fig`/`tab`/`eq`/`sec`/`alg`/`lst` 分别对到 `num` 相同的图、表、标题（含附录），`tag` 相同的公式，`role` 为 `algorithm`/`listing` 且 `num` 相同的 para 块；找不到目标（比如还没翻译到）只显示文字。带链接的 PDF 在给模型的材料里把链接标成 `[文字](#)`，提示这里是引用。问 AI 的回答也这样写
- `[^13]`、`[^*]`、`[^†]`：脚注标记（数字或符号，`∗` 当 `*`），链到同页 `role: "footnote"`、`num` 相同的块
- 讨论正文里空行分段；单独一段 `$$...$$` 是行间公式

JSON 里 TeX 的反斜杠要写两个（`\\frac`）。`\f` `\b` `\t` `\n` `\r` 开头的命令（`\frac`、`\bar`、`\text`、`\nu`、`\right`）写错会被 JSON 悄悄吃掉，`paper.py check` 会报“含控制字符”。

## discussion.json

```json
{ "schema": 2, "entries": [
  { "id": "d001-ab12c", "anchor": "s2-1-p4", "quote": "对它（即“真实”的平均评测分数）进行推断",
    "kind": "check", "title": "原句漏了一个符号", "body": "…", "at": "…" }
]}
```

| 字段 | 说明 |
|---|---|
| `anchor` | 块 id；不写表示整篇（显示在题头旁） |
| `quote` | 可选，锚点块**译文**里的一段原话（纯文字，不能含 `$` 公式），页面会给它加下划线 |
| `kind` | `explain` 解释 / `qa` 问答 / `insight` 感悟 / `reply` 回复用户问题 / `check` 原文核对提示 |
| `title`、`q`、`body` | 标题、问题（问答用）、正文（必填，支持行内标记） |
| `reply_to` | 回复用户笔记时填笔记 id（`easyread status` 里能看到），锚点自动跟随那条笔记 |

用 `easyread discuss ID --from 文件.json` 追加（数组或单个对象）；带已有 `id` 是修改；`--delete ID` 删除。`id`、`at` 不写会自动生成。

## reader.json（只读）

```json
{ "rev": 12,
  "edits": { "s1-p3": { "zh": "用户版本", "base": "改时译者稿的哈希", "at": "…" },
             "tab1#caption": { … }, "s1-recs#2": { … } },
  "notes": { "n…": { "id": "n…", "anchor": "s1-p2", "key": "s1-p2", "quote": "…", "prefix": "…", "suffix": "…",
                    "kind": "note | question | highlight", "color": "yellow | green | blue | pink",
                    "body": "…", "created": "…", "updated": "…", "deleted": false } },
  "paper_note": { "body": "整篇的论文笔记", "at": "…" },
  "progress": { "block": "s3-1-p2", "off": 0.4, "ratio": 0.35, "at": "…" } }
```

读到哪儿：`block` 是视口上部 30% 那条线穿过的块，`off` 是那条线在这个块里占的比例（块有几屏高时靠它落回原处），`ratio` 是全文比例，文献库列表上的百分比用它。1.4.2 及以前只有 `block` 和 `ratio`。

编辑的键：普通块是块 id，表/图题注是 `id#caption`，列表项是 `id#序号`。页面只通过 `/api/p/ID/ops` 发操作（`edit`、`note`、`note_del`、`paper_note`、`progress`），每个操作幂等、带时间戳，同一对象以较新的为准；服务端加锁、原子写、记日志。离线版导出的修改用 `easyread merge ID --from 导出.json` 并回。

**习题集模式的笔记**也存在 `notes` 里，区别只在 `anchor`（`key` 与它相同）和多出的 `place`：

- 讲解的一步：`study/p/<encodeURIComponent(题 id)>/<encodeURIComponent(步骤 id)>`
- 1.7 及以前的共用概念场景：`study/c/<encodeURIComponent(概念 id)>/<encodeURIComponent(场景 id，不含 concept/ 前缀)>`（现在不再产生，旧笔记照样显示）
- `place`：`{ "problem", "scene", "page", "no", "label" }`，`label` 如 `"12 页 1 题 · 场景标题"`，让不在习题集模式时也能显示出处。论文笔记没有 `place`。

文档笔记（`paper_note.body`）里的出处链接是 `[第 3 页](#b-<块 id>)`。锚点含 `[A-Za-z0-9_-]` 以外的字符时（习题集锚点）写成 `#b-x--…`：除字母、数字和 `-` 外的每个字符记作 `_` 加两位十六进制。

## item.json（只读）

`ai_indexed` 默认 true，控制该篇是否参与文献库自动检索。`category_review` 保存建议的请求标识、处理状态及待确认的分类名称与理由。确认后选定的分类追加到原有 `tags`，跳过只结束该建议。

文献库根目录的 `.similar-papers/<任务ID>.json` 保存相似论文查找的主论文、备注、批次进度和候选 ID。确认归类时先保存目标文件夹和所选论文，再逐篇追加到 `tags`，以便中断后继续。

```json
{ "added": "…", "tags": ["统计"], "status": "unread | reading | done", "starred": false,
  "last_opened": "…", "meta_override": { "title_zh": "…" } }
```

## job.json（后台任务状态）

`{"type": "translate", "state": "queued | running | done | partial | error | cancelled", "message": "…", "done": 4, "total": 14, "error": "", "failed": {"7": "原因"}, "scope": "all | body | first:N"}`。服务重启后 queued / running 的任务会自动继续。`partial` 表示还有未完成的内容。`failed` 记录页码和原因，其中 `boundary_failed` 列出的页已保存正文，点重试只处理页首句。旧任务没有此字段时沿用原有的失败页重试。每篇的翻译过程记在 `job.log`。

PDF 的 `paper.json` 在同一次写入中保存正文、`translation.done_pages` 和 `translation.boundary_pending`。后者用后一页的页码标记两页交界，其中 `translation.boundary_starts` 标记分属两批的交界。服务重启后可以继续核对。确认缺句时每次只补一句；无法确定原文顺序的位置可在 `discussion.json` 留下原文核对提示。

## layout.json（自动生成的原页定位）

```json
{ "s1-p3": {
  "page": 1, "src": "text", "box": [0.08, 0.10, 0.92, 0.90],
  "boxes": [[0.08, 0.60, 0.48, 0.90], [0.52, 0.10, 0.92, 0.30]]
} }
```

每个坐标框都是按原页宽高归一化的 `[x0, y0, x1, y1]`。跨栏段落的可选 `boxes` 保存各栏的独立区域，按从左到右排列；原页高亮和点击定位逐个使用这些区域，保留栏间空白。`box` 保留整体外接框以兼容旧数据；没有 `boxes` 时只使用 `box`。图表仍使用包含图像的完整区域。

服务首次打开已有文献时会用本地字符坐标重算定位，无需重新翻译；离线导出会包含同样的定位数据和高亮逻辑。

## chat.json（“问 AI”的对话记录，只有服务写）

```json
{ "threads": [
  { "id": "t…", "title": "我标红的那些公式有什么联系", "model": "opus", "mode": "paper", "answer_style": "standard", "created": "…", "updated": "…",
    "messages": [
      { "role": "user", "content": "…", "anchor": "s1-recs", "quote": "", "note": null, "at": "…" },
      { "id": "m…", "role": "assistant", "content": "……", "model": "Claude Opus 5", "anchor": "s1-recs", "note": null, "at": "…" } ] } ] }
```

一篇论文可以有多个对话。`note` 不为空时，这次是在回答页边那条笔记里的问题，回答同时写进 discussion.json（`reply_to` 那条笔记，`live: true`）。“放到页边”把一条回答写成 discussion.json 里的 `qa` 条目。提问时会把读者的全部标记（按颜色分组）一起交给模型。

`mode` 表示在哪里提问（`paper` 或 `study`），旧对话按有没有附带题目判断。删除的对话移到 `chat-trash.json`，格式相同，另有 `deleted`（时间）和 `batch`（同一次删除相同），30 天后连同只有它们用到的粘贴图片一起清除。

## study/（题集模式）

题集模式的数据放在论文目录的 `study/` 下。每个文件只有一方写，所以不会互相覆盖；所有写入都在 `study/` 目录锁内读、改、原子写。示例 JSON 见 `tests/study/fixtures/`。

| 文件 | 谁写 | 内容 |
|---|---|---|
| `state.json` | 页面（ops） | 设置、上次位置、O/△/X 记录、看过次数、“为什么？”提问、用户的修改和模拟实验设置。`rev` 每次有改动加一；各项带 `at`，较新的赢（示例：`state.json`） |
| `pages/page-012.json` | 模型任务 | 这一页找出的题：`schema`、`page`、`at`、`by`、`problems`（示例：`page-012.json`） |
| `reads/page-012.json`、`reads/p012-03.json`、`reads/new-012-<毫秒>.json` | 模型任务 | 重新识别的结果，等用户确认：`{schema, key, kind, page, at, by, hint, problems}`，`kind` 是 `page`（整页重找）、`problem`（一道题重读）、`add`（框选的范围）。确认采用或放弃后删除；重做时覆盖 |
| `boards/p012-01/board.json` | 模型任务、聊天 | 一道题的讲解：`schema`（3）、`id`、`version`、`at`、`by`、`from`（`make` 新做、`chat` 聊天里改、`back` 换回旧版）、`title`、`steps`（`{id, title}`）、`source`（讲解稿的全文）、`usage`、`seconds`（示例：`rl.board`） |
| `boards/p012-01/v/0001.json` | 模型任务、聊天 | 以前的版本，格式相同，最多 20 份 |
| `boards/p012-01/shared.json` | 页面 | 允许本书其他题复制的实验：`{schema, results: [实验 ID]}`。只对现在的讲解里内容完全相同的实验有效，改过的实验要重新允许。随讲解一起删除和恢复，重做的讲解从未允许开始 |
| `work/board-<题 id>/draft.json` | 模型任务 | 正在做的稿子，页面用它一步步显示，做完就删 |
| `trash/<时间>/<题 id>/` | 页面 | 删除的讲解，30 天后清掉（最多 40 批） |
| `answers.json` | 旧版模型任务、迁移 | 旧版“为什么？”的回答 `{schema, answers: {<提问 id>: {text, by, at}}, moved}`。打开题集时这些问答会搬进论文聊天（一道题一段对话），原记录不删，搬过的提问 id 记在 `moved`，不会重复搬（示例：`answers.json`） |
| `work/*.jpg` | 服务 | 给模型看的页图，可重新生成 |

可选的 `simulations` 按 `问题ID/讲解版本/步骤ID` 保存 `{at, rows}`。每步最多五组，最新的在前。清空后保留时间戳，防止旧操作恢复已删除的设置。每本书保留最近更新的 30 个步骤（含清空记录）。只记录数值和播放速度，不保存执行代码。

讲解稿（`source`）是一份纯文本：`=== id 标题` 开始一步，下面是 `text`、`eq`、`plot`、`plot3d`、`svg`、`table`、`ask`、`goal`、`note`、`code`、`symbols`（公式里字母的意思：`字母 | 意思 | 单位`；`eq` 里的 `pieces` 把公式分成有意义的几块）等块，`a = 1 in [0, 4]` 这样的一行就是一个滑块。写法见 `easyread/study/board/cards/board.md`。

每行 `result <id>` 引用当前版本或草稿的可选 `results` 字典中的一项（每步最多 8 个结果块）。键是规范化数据的 SHA-256 小写十六进制串，值含 `id`、`kind`、`title`、`columns` 和 `rows`。`kind` 为 `picture` 时改含 `width`、`height` 和 `svg`（最多 48 KiB）。Nuguna 1.23 及更早版本不认识这种结果。`kind` 为 `artifact` 时是交互实验，字段见下。1.24 及更早版本不认识，讲解正文里也要写出要点。只保留稿子实际引用的数据，相同数据只存一次。每次会话最多 32 项，规范化数据合计最多 1 MiB。回退版本时一并恢复。

- 有计算结果的步骤在 `steps` 中多一个 `resultIds` 列表。提问时只附上当前步骤的数据，大表只附首尾行和行数。
- `artifact` 含 `version`（1）、`title`（1–80 字符）、`description`（1–240 字符）、`files`（文件名到全文，按名称排序，必须有 `main.js`，最多 12 个，合计最多 65536 个 UTF-8 字节）、`libraries`（`[]` 或 `["three"]`）和 `image`（不带前缀的 JPEG Base64，最多 131072 字符）。单项规范化数据最多 256 KiB。读取时重新检查内容和 ID，损坏的一项不显示，不影响其他结果。提问时只附标题、说明、文件名和库名，不附源码和截图。源码随讲解保存，不要写入密钥或个人资料。
- `table` 支持 1–8 列、1–500 行，单元格为有限数字或最多 256 字符的纯文本。标题、列名各最多 80 字符。
- `series` 使用两列有限数字，至少两行，第一列严格递增。图表和数据表使用同一份数据。两种格式的数字绝对值均不得超过 2⁵³−1。

工具库从 1.31 起有两个可选字段。根对象仅在开启学习时写入 `learning: true`。学到的工具必须有至少两次验证记录（`checks >= 2`）和 `skill` 对象，后者仅含 `purpose`、`method`、`caution`。每项是去除首尾空白、包含字母或数字的单行文本，最多 160 个 UTF-16 代码单元。输入示例、运行结果和会话标识不作为技能字段保存。关闭开关保留已有技能。1.30 及更早版本会拒绝含新增字段的文件，回退前先关闭学习并移除学到的工具。

可复用技能单独保存在桌面用户数据目录的 `study-skills/skills.json`，包含 `version: 1`、`enabled`（默认关闭）、`skills`（最多 200 条）及 `removed`（最近 2000 个已删除的 ID）。每项含 `id,kind,title,purpose,steps,caution,check,uses,disabled`。类别为 `general`、`3d` 或 `video`，标题最多 80 个 UTF-16 代码单元，步骤 1–5 条，其余文字每行最多 240 个单元。ID 由类别和规范化标题确定，重复时只增加次数。每项在 `study-skills/nuguna-<kind>-<id前12位>/SKILL.md` 下有独立副本，文件头含 `name` 和 `description`。应用从索引读取和导出，修改副本不影响模型。删除技能会删除本机副本。

桌面端把代码工具单独保存在用户数据目录的 `study-tools/study-tools.json`。旧工具保留 `id`、`name`、`language`、`source`。通过样例后保存的工具还记录样例数 `checks`（1–5）和版本 `revision`（从 1 开始）。修订版用 `baseId` 引用同语言的上一版，版本号加 1，旧工具按第 1 版计算。删除上一版不影响已保存的修订版。历史记录只含时间、语言、模式和状态，`verified` 表示本组全部通过，`mismatch` 表示结果与预期不符。工具库不保存样例、预期值和运行输出。

工具可选字段为 `favorite: true`、`disabled: true` 和 `category`（去除首尾空白后 1–40 个 UTF-16 单元）。默认值省略。1.21 及更早版本不能读取带这些字段的文件。最近移除的一个工具只在内存中保留至撤销或退出。

桌面端的组合单独保存在 `study-tools/study-flows.json`，结构为 `{version:1,flows:[{id,name,steps,checks,links?}]}`，最多 100 个。名称去除首尾空白后长 1–80 个 UTF-16 单元。步骤为 2–8 个有序工具 ID，可重复，不嵌套组合。有字段连接时，`links` 与步骤间的间隔一一对应。每项为 null（传递完整值）或 `{from,to,fields:[{source,target,type,unit?}]}`，两端为 scalar 或 object，单个值的键为空字符串。两侧各自的键不能重复。全部为 null 时省略 links。组合 ID 是 `JSON.stringify([name,steps,links])`（无连接时保持 `JSON.stringify([name,steps])`） 的 UTF-8 字节的 SHA-256 十六进制摘要。相同组合再次验证只更新样例数。组合不保存源码、输入、输出或授权。移除工具不删除引用它的组合，恢复同一 ID 后可重新执行。

可选的 `outputSchema` 从验证通过的预期输出推断，只记录字段名、类型和用户补充的数字单位，不保存样例。结构与输入表单相同。数组、嵌套或结构不一致的输出不推断。

可选的 `inputSchema` 记录输入表单。其 `kind` 为 `scalar`（一个空键）或 `object`（1–24 个不重名的键），`fields` 依显示顺序记录 `key`、`type`（number、string、boolean）和可选的 `label`。数字可带 `unit`、`min`、`max`、正数 `step`，步长从下限或 0 起算。文本可带 1–32 个不同的 `options`。表单紧凑 JSON 最多 16 KiB。自动推断仅提取键名和类型。损坏的表单按无表单处理。1.22 及以前的版本不能读取带 `inputSchema` 或 `outputSchema` 的存储文件。移除表单不会移除 `outputSchema`。

单工具交换文件 `.nuguna-tool.json` 的第 1 版仅包含 `format: "nuguna-tool"`、`version: 1`、`name`、`language` 和 `source`。含表单的工具使用第 2 版，另带 `inputSchema`。两版均导入为待验证的草稿，不继承来源设备的权限、验证记录和版本关系。

1.7 及以前的 `lessons/`、`concepts.json`、`media/`、`edits/`、`old/` 不再读取，也不会自动删除；在「讲解管理」里点一下就能清掉。

坐标一律是相对页宽、页高的 0~1 比例，`[x0, y0, x1, y1]`，保留四位小数。

题（`problems[]`）：`id` 是 `p` + 三位页码 + `-` + 两位编号；编号只用来区分，用过的不再给别的题，页内顺序以数组里的先后为准（读取时给出 `seq`）；`no` 是书上的题号（字符串）；`boxes` 是题干和选项的框（分栏时有多个，不含答案和解析）；`kind` 为 `think`、`calc`、`memory`；`answer` 为 `{no, text, box, from}`，`from` 是 `book`（书上有）、`user`（用户填的）、`ai`（生成讲解时 AI 解出）、`""`（不知道，此时 `no` 为 0、`text` 为空）；`topic` 是所需概念的短名，用来把相同概念的题放在一起。跨页的题另有 `more`：`[{page, boxes}]`，最多两项。用户手动添加的题带 `hand: true`。

已经找过的页再找一次、一道题重读、框选范围，都不会直接改 `pages/`：结果先放进 `reads/`，服务端按文字、位置、题号给新旧两边的题配对（`easyread/study/reread.py`），分成没变、有变化、新找到、这次没看到四种，用户选中的才写入。题不会从 `pages/` 里消失；“没看到”的题被选中时只是隐藏（`fix.hidden`）。

`state.json` 的 ops：`settings`（只许 `model`、`effort`、`scan_model`、`scan_effort`、`lesson_model`、`lesson_effort`（题集按用途选的模型，缺省沿用 `model`/`effort`）、`order`（`book` 按书的顺序，默认；`concept` 按概念）、`follow`、`fold`，每个键各自比较时间，记在 `settings_at`）、`at`（上次位置）、`mark`（`o`、`tri`、`x`，同一 `at` 视为替换，按时间排序）、`mark_del`、`seen`（取较大的次数）、`why`、`why_del`（记 `deleted: true`；旧版“为什么？”，现在的页面不再发，只为兼容保留）、`fix`（只许 `no`、`text`、`choices`、`answer`、`kind`、`topic`、`boxes`、`more`、`hidden`，以及 `ok`（用户确认“这样是对的”，不再提示待确认）、`changed`（为真表示题意改了，早于它的讲解会标出“题目改过”））。用户通过 `fix.answer` 填的答案在列表里显示为 `from: "user"`。

## 数据目录里的其他文件

全库问答的段落索引仅保存在服务进程内。下一次查询按当前有效文献列表和 `paper.json`、`reader.json` 的版本重用或重建段落，移入回收站的文献会移出索引。每次问答的段数和模型报告的输入、输出 token 记在服务日志里。

| 文件 | 内容 |
|---|---|
| `config.json` | 设置：翻译引擎、各家 API Key（`openai.keys`，按服务商分开存）、问 AI 的模型名单和默认模型（`chat.models`、`chat.default`）、题集模式的 AI 设置（`chat.study`：`scan` 找题、`lesson` 讲解各自的 `model`/`effort`，空串表示跟随默认） |
| `prefs.json` | 界面偏好：阅读页字号、版心、主题、划线笔（`reader`），功能开关和快捷键总开关（`ui`），改过的键位（`keys`） |
| `easyread.log` | 服务日志，设置底部“查看运行日志”能看到 |

## 图：裁图和图内文字

- `box` 是模型给的图本身的归一化裁剪框 `[x0, y0, x1, y1]`，不含题注。翻译和只读原文整理都在合并锁里、块 id 最终去重之后才按 `box` 裁图，所以并发批次撞了 id 也不会指到别人的图
- 截图文件名是 `figures/crop-<页>-<哈希>.webp`，哈希包含页码、裁剪框和 PDF 文件身份：重译改了框会换新文件，不会沿用旧图或浏览器缓存。裁图失败就清掉 `src` 和 `box`，保留原页入口
- 没有 `box` 的图块（模型没给，或旧论文）：打开阅读页时后台按原页定位（layout.json）里的图区域补截，这个区域包含题注
- `image_en` 是图内可读文字原文，`image_zh` 是目标语言的译文（字段名沿用历史叫法），在图下单独显示，不改图片像素。只读原文先显示 `image_en`，补译时按 `id#image` 写入，编辑和重译用同一个键
- 旧论文不会自动调模型补提取图内文字；要重新整理对应页，或由 agent 核对原页后补上

## 为什么用 JSON 文件而不是数据库

EasyRead 是个人工具：一个人、一台电脑、几十到几百篇论文。每篇一个文件夹、几个 JSON，好处是能直接看、能直接备份和同步（网盘、git 都行），agent 在对话里也能直接读写；按“谁写哪个文件”分开之后，也不需要数据库的并发控制。文献库列表每次扫描各文件夹生成，几百篇以内是毫秒级。浏览器 localStorage 只用来暂存还没写进文件的修改和缓存偏好，不是数据的正本。

自定义回答方式保存在 `config.json` 的 `answer_prompts` 字段。`templates` 中每项包含稳定的 `id`、显示名称 `name`、要求文本 `prompt` 和使用位置 `where`（`paper`、`study`、`both`，没有时为 `both`）；`defaults` 按 `paper`、`study` 分别指定新对话的回答方式。1.10 以前只有一个 `default`，读取时两处共用。对话与消息保存 `answer_style`，使用模板的消息另存当时的 `answer_style_name`。

跨论文提问时，`chat.json` 的用户消息记录 `library_scope`。对应回答保存当时使用的 `sources`（论文、段落、标题和节选）和所选论文中没有提供正文的 `missing`。旧对话可继续使用。

项目文件夹记录按文献库存放在本机数据目录的 `folder-watch/` 下。每个项目用完整目录路径标识，保存相对文件路径和对应的论文 ID。同一 ID 可被多个项目引用。原有分类继续存放在论文的 `item.json` 的 `tags` 字段中。
