# EasyRead user guide

[Project home](../README.en.md) · [简体中文](guide.md)

> **Choose your reading language.** Translate papers into **Simplified or Traditional Chinese, English, Japanese, Korean, Spanish, French, German or Italian** (English is for papers written in other languages, such as German or French). Choose a language when importing, or set your default in Settings → General → Translate into (initially Chinese). The interface supports **English, Chinese and Korean**, independently of the translation language. You can also choose "Read the English original" on import and use the layout, highlights, notes and Ask AI without translating.

<p align="center"><img src="images/en/japanese.png" width="860" alt="Japanese abstract alongside the original English PDF"></p>

## How it differs from "throw the PDF into a translator"

- **Reads like a typeset book.** Serif body text, comfortable line length and spacing. Equations are re-rendered with KaTeX, tables become clean three-line tables, references stay in the original, and bold and italic in the original carry over to the translation. One click in the top bar for dark mode.
- **The original is always right there.** Toggle "bilingual" to show the English under each paragraph. Open the original page on the right: it follows your reading position and draws a box around the paragraph you're on.
- **Find text in a paper.** Press Ctrl / ⌘ + F to search both the original and the translation, with a match count and highlighted results. Enter / Shift + Enter moves to the next / previous match.
- **Translation and commentary are kept apart.** The main text is only the faithful translation. AI explanations and answers go in the margin, so you always know what the paper actually says.
- **Ask AI while you read.** Open the chat panel from the top-bar Ask AI button or the `A` key, with streaming answers. Quote several paragraphs at once (drag selected text into the input). Ask "how do the equations I highlighted in red relate?" and it finds your red highlights. Multiple chats, each with its own model: Claude, GPT (Codex), DeepSeek, Qwen, local Ollama… Click “Copy” under an answer. A checkmark and “Copied” appear on the button when the answer is on your clipboard. “Pin to margin” saves the question and answer beside the first paragraph you quoted, or at the start of the paper if you quoted none. Find saved answers under Notes → Annotations → AI. Pasted LaTeX equations render inside the input. Click an equation to edit its source in place. Clicking elsewhere restores rendering; invalid LaTeX stays visible as muted source text for further editing. Select text in an AI answer and choose “Quote and ask” to add a removable reference chip above the input while keeping your draft.
- **Annotate.** Four highlighter colors or underline, notes, questions. Send a question to AI with one click, or ask it to comment on a note. The notes panel collects annotations in reading order; filter and scroll through them. Clicking a card jumps to the passage; use Edit to change the note. Attach figures and tables by choosing thumbnails or dragging them from the paper, then expand them or edit their names. Hover over figure and table references in the text to preview them. Export selected annotations to Markdown (Obsidian, Notion).
- **Edit the translation.** Double-click a paragraph to edit it; change a term in the glossary and it's replaced everywhere.
- **Not just arXiv.** Drop in any PDF, or paste an arXiv ID, DOI, paper title or paper page (OpenReview, ACL, NeurIPS, bioRxiv, PMC, journal sites). It finds the open PDF and fills in authors, year and venue.
- **Move over from Zotero.** In the import dialog, "Move your whole Zotero library" finds your Zotero data folder and brings over every paper with a PDF, along with its collections (nested ones stay nested), title, authors, year, venue, DOI and abstract. It only reads a copy of the Zotero database and never changes Zotero; you can run it again later. "Import a whole folder" does the same for a folder of PDFs: subfolders become nested folders in the library. Both run in the background and can be stopped; nothing is translated until you ask.
- **Categories, local folder sync, and auto-translate.** The library uses unified **Categories** (up to two levels, with drag-and-drop reordering and nesting). Click **+** next to **Categories** in the sidebar to create a category, or open any category's **⋯** menu to optionally link a local folder and enable **Auto-translate on add**. Ordinary categories show a tag icon, while categories linked to a local folder show a folder icon and sync PDFs plus first-level subfolders while EasyRead runs. When **Auto-translate on add** is enabled, untranslated papers dragged in, imported inside the category, or newly synced from disk start translating automatically (files already on disk when turned on are only imported). Active settings appear as a status pill beside the category title, and the right-hand paper details show only the paper's assigned category chips with a lightweight **+ Add category** menu.
- **Ask AI templates.** Choose an answer template next to the question box. New chats use the standard answer, which keeps simple answers brief and uses the paper to explain how a method works or under what conditions an experiment supports a conclusion. In **Manage templates**, the list marks the current selection and the default for new chats. Open a built-in to read its instructions, then choose **Use as a starting point** to make an editable copy, or start with a blank template. Select one of your templates there to edit or delete it. Saved templates are available in any paper.
- **Codex model list.** Editing a Codex model shows the local CLI version. **Rescan** queries that CLI for available models. You can also pin the configured default model by name.
- **Library font size.** Open **Aa** in the library toolbar and use − / + for five percentage points at a time, or enter a percentage and press Enter. Dragging the slider applies the change on release. Select **Reset** to return to 100%. The browser remembers the library text size. On desktop the button and zoom shortcuts share the same window scale.
- **Find and open a paper.** Select a collection in the sidebar or search titles, authors, categories, or abstracts in the toolbar. The view buttons switch between the list and a grid of first-page previews without changing collections. Use **Continue** to return to the last unfinished paper. The arrow opens a paper; the information button shows its details. Batch actions and Smart classification are under **⋯** in the toolbar.
- **Resize paper details.** Drag its left edge. With the divider focused, press Left or Right to resize, or Enter to reset. The width is remembered on this device; on small screens the details fill the window.
- **Make room while reading.** Open **Aa → Text width** and choose Standard, Wide, Fit window, or a manual width. Drag the inner edge of the outline or reading sidebar to change their respective widths. Use the arrow keys on either divider or press Enter to reset it. Narrow windows adapt to fit.
- **Reader typography.** Open **Aa** in a paper to adjust font size, line width or line spacing. Use − / + beside each slider, or edit the value on its right and press Enter. While dragging, the number previews the change. Release the slider to reflow the text.
- **Back and forward.** After a long jump from the outline or a citation, use the mouse side buttons to scroll smoothly back to your reading position or forward to the target. With reduced motion enabled, the reader moves there immediately.
- **Automatic import.** Under “Import a whole folder”, select a directory, turn on “Automatically import new PDFs” and choose Import. For an empty folder, choose “Enable automatic import”. To link files in place, expand “More options”. While EasyRead is running, completed PDFs appear in the existing categories. Select the folder again to stop automatic import.
- **Reading font.** In Aa or Settings → Reading, open Font and type to search installed fonts. Serif is the default. Serif and Sans-serif appear first. The text, tables, notes and Ask AI use that font. Code keeps its monospace font.
- **Add a cited paper.** Choose **Add to library** below a reference, then **Add only** or **Add and translate**. EasyRead uses its link, DOI or arXiv identifier, or looks for a matching title. If the PDF is unavailable, enter a link or choose a local PDF. Select the reference number to return to a citing passage.
- **Paper actions.** Right-click a paper and choose **Add to category…** to select a category. **More** contains reading status, export and trash.
- **A library of your own.** Pin papers and categories, create categories and drag papers into them, nest categories up to two levels (right-click → "New subcategory…"; a parent category lists everything inside it), recent reads, search, unread / reading / done, stars, reading progress, copy citation (GB/T 7714, APA, BibTeX), export a single-file offline HTML to share, "Export for phone" (read-only and small, open it in a phone browser), or "Export EPUB (e-reader)" (including translation, original text, figures, highlights, and notes). Deleted papers go to a trash you can restore from. Custom keyboard shortcuts.
- **Export EPUB.** Right-click a paper and choose “Export & cite… → Export EPUB (e-reader)” or use the reader’s About menu. Equations are embedded as vector images. Unsupported expressions retain their original LaTeX. The file includes highlights, annotations, AI discussions and paper notes, so check these before sharing.
- **Cloud library and batch citations.** Move your library to another drive or a synced folder in Settings → Library location; your cloud drive client handles syncing. Copy or save citations for a paper list or folder in GB/T 7714, APA or BibTeX.
- **Answer styles for papers and for workbooks.** Papers offer Standard, Brief, Plain language and In depth; workbooks offer Standard, Brief, Simpler and Hint only (the next step, never the answer). The style you pick is remembered separately for papers and workbooks. Answers follow the translation language, or the interface language if the paper is not translated.
- **In depth.** For when you want to know why the authors did something and how far a result really holds: it reconstructs the problem they set out to solve, separates load-bearing design from decoration, works key formulas through with concrete numbers, and checks figures, tables and baselines against the text. Anything the paper does not report is said to be unreported.
- **Workbook questions send only what is needed.** The current problem's text, choices, answer and its picture cut from the book, plus the lesson step on screen. Another problem named in the question is added, and a page of the book only when the question is about the book.
- **Tidy up conversations.** Choose Select in the conversation list to pick several (Shift for a range), filter by workbook, paper or current problem, and delete them together. Undo right away, or restore within 30 days from Deleted conversations.
- **Know what you're spending.** Every translation and every AI answer records its token usage; with a Claude subscription you also see how much of the 5-hour / 7-day quota is used and when it resets.
- **Doesn't lose your work.** Every edit is saved in the browser first and only cleared once the local server confirms it's on disk. If a re-translation touches a paragraph you edited, you get a notice, not an overwrite.

<p align="center"><img src="images/en/chat.png" width="860" alt="Ask AI while reading"></p>

<p align="center"><img src="images/en/library.png" width="860" alt="Library"></p>

## Pick your translation model

| Engine | What you need | Notes |
|---|---|---|
| **Claude Code** (recommended) | [Claude Code](https://docs.claude.com/en/docs/claude-code/setup) installed and logged in | No API key, uses your subscription. Looks at the page image to check equations. Best quality |
| **Codex CLI** | [Codex](https://github.com/openai/codex) installed and logged in | No API key, uses your ChatGPT account |
| **CodeBuddy CLI** | Install and sign in using the [official CLI docs](https://www.codebuddy.cn/docs/cli/headless); your account needs CLI access | No API key. Type the model name, or leave it empty for the CLI default. [The current free trial does not include CLI access](https://www.codebuddy.cn/docs/workbuddy/Pricing); credits are shared with WorkBuddy on the same account |
| **ZCode CLI (experimental)** | Install and sign in using the [official CLI guide](https://github.com/zai-org/ZCode/tree/main/apps/zcode-cli/docs/usage), with `zcode` available on PATH | Reuses the local login and model settings. Supports translation, Ask AI and image attachments when the selected model supports them. Real-account calls still need verification |
| **OpenCode / Antigravity / DeepSeek Harness** | [OpenCode](https://opencode.ai/docs/), [Antigravity](https://antigravity.google/docs/cli) or [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) installed and logged in | Uses its own login. Choose the model and reasoning level from a list |
| **Grok Build / Cursor CLI** | [Grok Build](https://x.ai/cli) or [Cursor CLI](https://cursor.com/docs/cli/installation) installed and logged in | No API key, uses that subscription. Type the model name, or leave it empty for the CLI's default |
| **API · China**: DeepSeek / Zhipu / Alibaba Bailian (Qwen) / Kimi / SiliconFlow / ModelScope | API key | Zhipu GLM-4.7-Flash and SiliconFlow small models are free; DeepSeek costs cents per paper |
| **API · International**: OpenAI / Anthropic / Gemini / OpenRouter / Groq / Cerebras | API key | Gemini, OpenRouter, Groq, Cerebras have free tiers |
| **API · Local**: Ollama / LM Studio / llama.cpp / vLLM | [Ollama](https://ollama.com) or [LM Studio](https://lmstudio.ai) | Fully offline. qwen3.5:9b recommended (4b for small GPUs) |
| **API · Custom endpoint**: any OpenAI-compatible API or relay | URL + key | Both Chat Completions and Responses formats; save named endpoints for reuse, with a separate key for each URL; "Fetch model list" pulls model names from the endpoint |

Settings auto-detect what's installed; "Test one sentence" tells you right away whether an engine works. If a translation finishes with some pages missing, select the paper in the library. The Translation panel groups failed pages by reason, such as a network error or an exhausted quota. You can retry just those pages in one click.

When a sentence crosses a batch boundary, the first batch finishes it and the second starts at the next sentence, even in the same paragraph. EasyRead saves both pages before checking the boundary. A confirmed omission requests just the missing sentence. If quota runs out during this step, select **Retry boundary sentences only** when it resets. Ambiguous layouts can leave a note beside the text for comparison with the PDF.

Papers are translated one at a time by default, with parallel batches still available within each paper. In Settings → Translation, choose 1–4 concurrent papers and restart EasyRead to apply. Paper concurrency multiplies batch concurrency, increasing memory use and the risk of model rate limits; keeping the default of one paper is recommended. See the [configuration notes](paper-concurrency.md).

**Manual translated figures**: If you translated a figure with another tool, put it back in place without turning on figure generation. Drop the image file onto the figure in the paper or in the dock's **Figures** tab, hover over the figure and press `Ctrl+V` / `Cmd+V`, or right-click it and choose **Add translated figure → Upload image… / Paste from clipboard**. The same menu replaces or removes it later. Manual translated figures follow the Original / Translation / Bilingual view, stay in place after text edits or recrops, and are kept by batch figure generation. After you translate the page again, they return to the figure with the same number. If the match is uncertain, the image is left off and you can add it again.

## Install

**Easiest: download the installer** (no Python needed). From [Releases](https://github.com/Edwardxlai/easyread/releases/latest):

- **Windows**: `EasyRead-Setup-x.x.x.exe`. It is not code-signed; if SmartScreen says "Windows protected your PC", click "More info → Run anyway".
- **macOS** (Apple silicon): `EasyRead-x.x.x-arm64.dmg`, drag EasyRead into Applications. If macOS blocks the first launch, follow the matching instructions below.
- **Linux**: `EasyRead-x.x.x.AppImage`, `chmod +x` and run it.

Where papers and settings live: the Windows installer keeps them in a `data` folder inside the install directory (kept on updates and uninstall); macOS and Linux use the `EasyRead` folder in your home directory (same place as the pip install). Reinstalling keeps them. If you set the `EASYREAD_HOME` environment variable, the desktop app uses that directory and skips automatic migration of the old Windows data folder.

Updating: the Windows and macOS apps and a directly launched Linux AppImage update in-app. When a new version is out the top bar shows it (or check from the question mark at top right); click "Update", let it download in the background, then click "Update and restart". An extracted AppImage or a source install downloads the new version from Releases. macOS and Linux users on 1.3.2 or earlier need to download 1.3.3 manually once; on macOS, keep EasyRead in Applications for in-app updates to work.

If the GitHub API is unavailable, EasyRead checks the version on the [official releases page](https://github.com/Edwardxlai/easyread/releases/latest). Release notes may be missing in the app. Open that page to read them or download the installer.

### First launch on macOS

1. **“Developer cannot be verified” or “Apple cannot check it for malicious software”**: click **Done** (not **Move to Trash**), open **System Settings → Privacy & Security**, scroll down to the security message, and click **Open Anyway**. Click **Open** in the confirmation dialog, then enter your login password or use Touch ID when prompted.
2. **“EasyRead is damaged and can’t be opened”**: download it again from the [official EasyRead Releases](https://github.com/Edwardxlai/easyread/releases/latest) and drag the app into Applications. This warning can also mean the file is damaged or has been modified; it does not identify the cause by itself. Only after confirming that your copy came from that official repository and that you trust it, run the following in **Terminal**, then open EasyRead again. This removes the quarantine attribute; it does not repair a damaged file.

   ```bash
   xattr -dr com.apple.quarantine /Applications/EasyRead.app
   ```

3. **Why verification may fail**: the macOS package is signed with the project's own self-signed certificate (so in-app updates work), not an Apple developer certificate, and is not notarized, so macOS may block it. The code is open source; you can also [run from source](#run-from-source).

If macOS says the app **“will damage your computer”**, or explicitly detects malware and asks you to move it to the Trash, stop the installation and do not use the steps above to bypass the warning. Follow [Apple’s official guidance](https://support.apple.com/en-us/102445).

<a id="run-from-source"></a>

**Or run from source** (needs Python 3.10+): download the latest zip from [Releases](https://github.com/Edwardxlai/easyread/releases/latest) and unzip it (or `git clone` this repo).

**Windows**: double-click `start.cmd`. The first run sets up the environment (about a minute); after that it opens right away.

**macOS / Linux**: in the unzipped folder, run

```bash
./start.sh
```

When started this way, the background service quits on its own about 15 seconds after you close every EasyRead page in the browser; if a translation is still running, it waits until that finishes.

**Or with pip** (data goes to `~/EasyRead`):

```bash
pip install git+https://github.com/Edwardxlai/easyread
easyread
```

Your browser opens `http://127.0.0.1:8765`. The server only listens on localhost.

## Usage

**Read the PDF beside your notes.** Open the sidebar and use **+** to add Notes. To read the PDF on the left and the translation on the right, open **Aa** in the toolbar and set **Sidebar position** to **Left**. Drag the edge facing the text to adjust the width. Choose **Split side by side** under **+**, or drop the Notes tab on the right edge. Drag the divider to resize the panes. Drop a tab near the top or bottom to stack panes. Close the sidebar to resume reading.

**Copy or save a figure or table.** Right-click an original or translated image in the text or sidebar to copy it or save a PNG. Right-click a table to copy its cells into a spreadsheet or save a TSV file.

With PDF follow enabled, scroll either the translation or the PDF. Both panes highlight the passage at the center of the pane you scroll, and the PDF tracks progress within the translated passage, keeping the whole highlight comfortably in view for shorter passages. For taller highlights it follows the lines you are reading near the middle of the panel. Scrolling the PDF brings the matching passage into view in the text.

**Zoom the desktop app.** Use Ctrl with `+`, `-`, or `0` to enlarge, shrink, or reset the entire window, including the library and sidebar. On macOS, use ⌘.

**Search across papers.** Open **Side panel**, choose **+ → Ask AI**, then select **Sources** in the composer. The default is the current paper. Choose **Select manually** to see paper titles grouped by category. Check individual papers or a whole category, or search by title or category. Selecting sources uses no model calls. Sending a question retrieves up to eight passages from the selected papers. Select a numbered citation to open its paragraph.

**File papers.** Enable **Suggest categories after translation** in Settings → Reading to use one extra translation-model call per paper. The library collects suggestions as they arrive in one window. Each paper shows the proposed existing or new categories and reasons. Edit names, confirm or skip each paper, or choose Later and reopen Category suggestions. For single-paper suggestions, open the **⋯** menu in the paper details and choose **Add to collection… → Suggest categories**.

**Smart classification.** Open it from a paper’s details or under **Add to collection…** in its context menu to use that paper, or use Smart classification on the library page to choose a paper by its original or translated title. Select **Find** and keep reading. Your default Q&A model compares titles and abstracts, using your note as the criterion if provided. Reopen **Smart classification**, expand the paper under **Recent searches**, adjust the selected papers, then accept the suggested category, pick an existing one, or select **＋ New category…** to enter a name. Older searches can request a suggestion with **Suggest a category**. Select **File** to add the seed and selected papers together. The number next to **Smart classification** counts outstanding searches. Use the trash icon beside a search to delete its record.

**Web articles and deployment.** Paste a blog URL to read, annotate and export the archived page. For articles hosted in a static Hugging Face Space, paste the Space's share link. Dynamic pages need Chrome or Edge. [Web article details](web-articles.md). Deployments can set `EASYREAD_TARGET=zh-Hant` to default to Traditional Chinese. A saved language preference takes precedence.

On desktop, **Web layout** opens recognized interactive articles in place. Use the existing **Original**, **Translation** and **Bilingual** controls while operating the original charts. Click **Web layout** again to enable this for an older article. Translation and Bilingual automatically translate visible buttons, chart labels and newly opened popups. Saved translations work offline. New labels use the configured translation engine.

Select text in interactive Web layout to highlight or underline it in four colors, add a note or question, quote it in a paper note, translate it, ask AI, or copy it. Select text within one translated paragraph to see its original.

1. Open Settings (top right) → AI models: add the models you want, then pick one each for translation, Ask AI, finding problems and explanations under “Where each model is used”.
2. Drag a PDF into the window, or paste an arXiv ID, arXiv / OpenReview link or a direct PDF link (`Ctrl+V` on the library page works too). For long papers you can translate just the main text, or a page range such as pages 5–12. You can also pick the model and target language for this import, or choose "Read the English original" to lay out the paper without translating; use "Translate to…" any time later. Whole-paper jobs above 60 pages ask for confirmation by default; change the limit in Settings → Translation.
3. Translation runs in the background page by page. Translated parts are readable immediately; untranslated pages show the original. Importing more than 5 PDFs at once asks before translating them all (the default is "Import only"); "Stop translation" at the top of the list stops every running job and keeps what is already translated.
4. Click a paragraph for its action bar; select text to highlight, note or ask. Shortcuts are listed and editable under Settings → Keyboard shortcuts; the question mark at top right has help and updates.

### Workbook mode

**Code execution on desktop** is off by default. In Settings → AI models → Code execution, choose Python, JavaScript or both. Start with Workspace and ask before each run. The AI can check calculations while creating or revising an explanation. Each run uses a fresh offline environment with Pyodide or browser JavaScript. Replaying an explanation never runs its code.

Ask the AI to show a calculation as a table or line chart, or use a tool that draws to put its picture in the explanation. The table below the chart shows the exact values. Each version keeps its own results, so you can revisit them with code execution off. In the same settings panel, search saved tools by name, language or ID. Choose **Show more** to see the next 20 matches.

Open **Tool library** from Code execution, the problem list or the **⋯** menu in an explanation. When the explanation is idle, choose **Create in explanation**, or open a tool and choose **Ask AI to use this tool**. Review and edit the draft before submitting it to regenerate the explanation.

**Let AI learn reusable tools** is off by default. In the desktop Tool library, enable it and allow the language you need under Code execution. While answering a workbook question with an explanation, the AI can keep a general calculation tool after checking at least two distinct inputs. Ask it to calculate synchronous speed for several frequencies and pole counts, then try another problem. The AI decides whether to keep the tool. You can still explicitly ask it to save a tool.

Open a learned tool to check its source, purpose, method and cautions. The desktop stores these locally. A model you use later may receive the tool name, input fields and notes across workbooks. Avoid private details. Turn learning off to hide learned tools from AI suggestions and AI use while keeping them available to you. You can also disable or remove individual tools. Before returning to 1.30, turn learning off and remove all learned tools because the older library cannot read the extra fields.

**Reusable skills** in the desktop **Tool library** has a separate switch, **Let AI save and reuse skills**, off by default. Enable it and allow JavaScript under Code execution. Ask for a 3D experiment with a slider and have the AI check both the initial view and the changed view. Publishing a working experiment can save a method automatically. Saving a WebM can add recording advice. To also collect methods from newly learned calculation tools, enable tool learning.

Try asking how to apply a saved method to a different problem. Search by purpose or filter by General, 3D or Video. Inspect the steps, caution and check before sharing an exported `SKILL.md`. The app keeps the files locally. The selected model may receive their contents across workbooks. Turning the switch off stops new AI access and collection while retaining the files. Disable or delete individual skills to exclude them. Exported copies remain separate.

**AI tool suggestions** helps you choose between an existing tool, a new tool and a sequence of tools.

1. Describe the calculation, including the input, units and expected output. From an explanation, **Use current problem** copies the problem text into the editable field. Check it before sharing. **Find local tools** searches your device without contacting the model.
2. Review the checked candidates. You can choose up to 20 or leave them all unchecked. **Ask AI to plan** sends the question, enabled languages and each selected tool’s name, language, revision, passed example count and any known input and output field names, types and units to your explanation model. Tool IDs, source code and run history stay local. Check that each field means what the next step expects.
3. Review the steps and independently check the expected answers. For a missing step, choose **Create missing tool**, review the request and use the draft checks below. Saving the new tool returns you to the plan. New tools remain in your library even if you discard the plan.
4. **Verify and open tool** checks a single recommendation. **Verify and save flow** checks a sequence. Both run examples in the offline workspace. If a check fails, you may ask for a different plan up to twice. This sends the original question, candidate metadata, earlier plan, affected step, reason and example number if a check ran. Sharing the example inputs and expected results is optional. Replanning preserves your examples.
5. After verification, choose **Try tool** or **Run flow** to run with your current permissions. You can inspect each result using the views described below.

**Create with AI** works from the library without regenerating an explanation. Describe what you want, the inputs and the expected result, then choose Python or JavaScript. **Generate draft** sends your request to the configured explanation model. No documents or problems are attached. You can cancel generation. A malformed response can trigger one more model call.

Review the code and check the expected values independently. **Verify and preview** runs the examples in the offline workspace. If a check fails, **Ask AI to repair** sends the request, current code, examples and reason to the model. You can request up to two repairs, both checked against the same examples. Verify the revised draft again. Passing the examples does not guarantee correctness. Review the form preview and choose **Save tool** within ten minutes. Editing the draft, stopping programs or changing permissions requires another verification.

To write code yourself, choose **New tool**, name it and select Python or JavaScript. The starter code doubles `3` to give `6`. After editing the code, supply 1–5 JSON inputs and independently calculated expected values. Choose **Verify and save**. Creating a revision keeps the original. **Try tool** uses your current permissions, including local file and network access in full system mode.

Open a tool to inspect its code, mark it as a favorite, set a category or disable it. Choose **Save settings** to apply changes. Disabled tools are unavailable to AI. You can undo the most recent removal until you quit. Check the full source before sharing an export. Importing a `.nuguna-tool.json` file opens the editor. Review the code and provide your own examples before verifying it.

**Input forms.** When you or AI save a verified tool, matching examples of numbers, text, booleans or flat objects generate a form. The form stores field names and types, so avoid personal details in keys. Example values are discarded. For older tools, enter a sample in JSON and select **Create form**, or add fields manually. Leave the variable name blank for a single value. For objects, match the variable names to the keys the code reads.

Use **Edit form** to add units, set both limits for a slider, or list text choices one per line. Check the values and select **Try tool**. Switching to JSON lets you enter arrays, nested data or values outside the form limits. The form is included in exports. Version 1.22 and earlier cannot read a library that holds tools saved in 1.23, even after you remove their forms. If you may go back, copy the `study-tools` folder before updating. If you have already updated, remove the form from each tool you need and export it, then remove every tool with a form or output fields from the library. Import the files again after downgrading.

**Viewing results.** Try a tool that prints a single JSON value. A list of numbers uses positions starting at 1. To graph a function, have the tool return sampled pairs such as `[[-1,1],[0,0],[1,1]]`. Increasing x values give a line. Repeated or unordered x values give a scatter plot. Named numbers such as `{"red":3,"blue":5}` give bars. Drag a 3D plot of `[x,y,z]` triples to rotate it. Switch to **Table** or **Raw output** to check exact values without running again. Charts and tables support up to 512 rows and 24 columns. 3D plots support up to 128 points with coordinates from −10⁹ to 10⁹. Other output remains available as text.

**Tools that draw.** When you create a tool with AI, say what you want to see, for example “draw the circuit and label each branch current”. The tool draws a new picture from the input on every run, and **Raw output** shows the calculated values. When an explanation uses the tool, the AI places that picture in a step. Tools you saved earlier do not start drawing on their own: create them again with AI.

**Experiments in explanations.** When you need to change conditions and watch what happens, and an ordinary graph cannot show it, the AI can build a small experiment for the explanation. For example, a 3D view can show how three-phase currents make a rotating magnetic field. You do not need to choose a library or write code.

1. Enable JavaScript under Settings → AI models → Code execution. In an existing explanation, try asking the AI “Let me change the number of poles and the frequency and see how fast the field turns.”
2. The AI runs the experiment and checks the picture before adding it. If you chose to be asked before each run, you confirm the AI's test runs and each time you open the experiment.
3. The explanation shows a still picture and what to look for. Choose **Open experiment** to use it in a new window. Closing the window stops it.
4. To change it, just ask: "swap phases B and C" or "start at 50 Hz". The AI makes a new version from the existing experiment. If you prefer the old one, choose **Undo**, and the earlier experiment returns with the earlier explanation.

Experiments run offline in a separate desktop window. They cannot use the internet or read your files, even with full access selected. If you turn off code execution, the saved explanation still shows the picture and text. The experiment's code is saved with the explanation, so keep passwords and personal details out of it. Check important values independently.

**Use an experiment again.** Try “Show me how the angle changes the range of a projectile” or “Help me practice sorting materials into conductors, semiconductors, and insulators.” The AI can search for a suitable example and adapt a copy. The creation record shows the search, copying, and preview steps.

To use a saved experiment in another problem, turn on **Allow copying to other problems in this book** below its picture. This lets the AI read and copy the source code in this book. A different version needs separate permission. Turning the switch off prevents new copies and keeps earlier copies intact.

Ask the AI to show a formula alongside the experiment. The desktop app typesets supported LaTeX expressions offline with KaTeX. The same formulas appear in the preview and the recording.

**Save video** starts a fresh run of the experiment after you choose a location. Change the controls in the recording window. Only that experiment is recorded, without audio. Choose **Finish and save** on the lesson card or wait for the 30-second limit. **Cancel** or closing the recording window discards the recording. The desktop app saves one WebM video at a time.

**Run automatically when inputs change** is optional and starts off each time you open a tool. It is available for forms in the offline workspace with automatic approval. Each pause after editing can start a new run, recorded in history. Use it only for code you trust. Switch it off to return to manual runs. Switching to JSON also turns it off.

**Tool flows.** Open **Tool library → Tool flows → New flow**. Name the flow and choose 2–8 saved tools in order. Python and JavaScript can be mixed. Each tool must print one JSON value. The next tool receives the fields shown by the arrows as `inputData`. If either side lacks field information, it receives the entire JSON value. For example, a tool that doubles a number followed by one that squares it turns `3` into `6` and then `36`. Enter `3` and `36` as the first example. **Verify and save** checks 1–5 examples in the offline workspace.

**Check the connections.** After successful verification, the library can infer a single value or a flat object from consistent examples. In the tool details, open **Output fields**, enter the actual units for numeric results and save settings. The input form controls input units. Units are never converted. Missing units cannot establish a match in meaning.

For example, if a tool returns `{"speed": 3, "note": "sample"}` and the next expects `{"v": 3}`, confirm that `speed → v` means the same thing and that dropping `note` is safe. Equal field names take priority. If several fields fit, or types or known units conflict, choose another tool, add a conversion step or ask AI to replan. The app stops before executing the next tool if the linked value has the wrong type or is missing.

Open a saved flow, review the code for each step, enter the first input and select **Run flow**. Your current execution permissions apply. In full system mode each step can change local files and access the network. Stopping a flow cannot undo earlier changes. If approval is required, you can review each step before it runs. **View step result** lets you inspect intermediate values and charts without running again. Changing the input clears the results.

Flows keep the exact tool versions you selected. If a tool is missing or disabled, restore or enable it, or choose **Copy as new flow** and select a replacement. Saving with the same name, steps and connections updates the example count. A different mapping creates a separate flow. If a connection changes, copy and verify the flow again. Older flows keep passing whole JSON values. Removing a flow keeps the original tools.

To check a reusable tool, ask the AI to try examples with known answers. Each example runs in a fresh offline workspace, even with full access enabled. If approval is on, review the inputs and code once for the whole group. The tool list shows how many examples passed when the tool was saved. Other inputs may give different results. Search for `v2` to find second versions. You can still use the earlier version by its ID.

The AI can look for a saved tool by task before writing code. Searching runs no code. If a result differs from the expected answer, the AI can correct the code twice using the original examples. Each correction follows your approval settings. If you decline or both corrections fail, the AI can continue with the built-in explanation tools. The activity record shows each attempt.

For a graph, ask the AI to check a specific slider value. The preview can flag a point, label anchor or shape outside the visible range and identify the relevant axis. The AI can then adjust the graph and check the same value again.

Full access uses Python or Node.js installed on your computer. Code can read and change files, install packages and use the network with your permissions. Only enable it for trusted work. Automatic approval skips future run prompts. The app asks before granting more access. Refresh this section to check activity, stop running programs or remove saved tools. Saved tools keep their source on this computer and follow your current permissions.

Open a workbook PDF from your library. Select the workbook in the library and click "Study with the workbook" to open it in a new tab; the "Reading | Workbook" switch in the reader's top bar also moves between the two modes of the same document. A workbook does not need a translation: when you drop the PDF into the library, click "Import without translating".

- **Choose how to study.** Problem list hides answers by default. Use Show answers in the list or the lesson header to switch this for the workbook on this device. Preview always shows the answer. Learn walks through the solution, which may itself reveal the answer.
- **Pick up where you left off.** Resume the last lesson or start today’s review. The list shows the last three ratings per problem. Select them to see the full history and next review date. Shortcuts for up to three topics open a problem with a recent △ or X.
- **Try Practice.** Work from memory, uncover each step and rate yourself O, △ or X. Each choice shows when you will see the problem again. Skip leaves it unrated. At the end, review the remaining problems or undo the last rating.
- **Ask for help.** Get a hint or choose a question under “I’m still unsure”. Edit the draft in chat and send it when ready.
- **Try a simulation.** Ask for a projectile experiment, pause it, and move one step at a time. Change the launch angle or slow playback to 0.25×. Save up to five sets of slider values and speeds for the current step. Loading a set pauses playback. Reset restores the initial conditions and normal speed. Saved settings belong to that version of the explanation. The workbook retains the 30 most recently updated steps.
- **See motion that follows a rule.** Pendulums swinging wide, bouncing balls, falling with air resistance, orbits and charging capacitors are worked out from their rule, not from a rough formula. Change a slider and the whole motion is worked out again. Before a lesson is finished, the app checks that quantities such as energy stay constant where they should.
- **Look around solids.** Spheres, boxes, cylinders, cones and prisms keep their true proportions in 3D. They can be see-through, so you can look at a cross-section or at what is inside.
- **Compare graphs.** Change a slider and select Enlarge and compare to see the initial and current values side by side, or stacked on a narrow screen. Close with Escape.
- **Compare experiments.** In a simulation, choose initial, current or saved settings for A and B. Both plots follow one slider, which may represent progress instead of seconds. The comparison starts paused and leaves your settings intact. Select a quantity under **Traces and measurements** to overlay A (solid) and B (dashed). The table estimates extrema, their positions and the difference B − A. Dots mark estimated crossings. A period appears only when a repeating pattern can be confirmed. Rapid changes and gaps can hide events. **Ask AI about the difference** prepares a draft for you to review before sending.
- **Find only what you need.** The whole book is never processed at once. In the "Problem list" step, turn the pages of the book in the "PDF" tab on the right, click "Pick this page" on each page with problems (up to 5 at a time), then click "Find problems". It is the same "PDF" tab as in the reader, with the same page turning and zoom. Pages that were already searched ask for confirmation first. Once the problem you are learning has an explanation (or is getting one), the next explanation may be prepared in the background unless you use a metered API.
- **Fix what was read wrong.** Every problem found is framed on the page with its number, so a problem without a frame is one that was missed. Click "Missing problem" at the top right of the page and drag a box around it (up to 3 boxes when it spans columns or pages); let the AI read it or type it in yourself. For a problem that was read wrong, open "⋯" and choose "Read this problem again" (one line about what is wrong helps), reframe the area, or edit it by hand. If the whole page is off, click "Search this page again". **A new reading never overwrites anything by itself**: you see the current and the new version side by side, and only what you select changes. Lessons and marks stay with their problem. Problems whose choices, answer or number look odd are labelled "Needs a check".
- **Easy with many problems.** Each problem takes one line, grouped by page. In a long list only the page you are looking at is open, and the list follows as you turn the pages. Search for "page 12", "no 3" or words, or show only problems with no lesson, that need a check, or that are hidden. Tick several problems (Shift selects a range, the page heading selects the whole page) and a bar offers "Make lessons", "Remake lessons", "Read problems again" and "Hide". After 3 failures in a row the rest of that kind stops, so no quota is wasted.
- **Delete several explanations.** Select problems and choose **Delete explanations** in the bottom bar. The count includes only existing explanations. Search and collapsed groups keep your selections, so check the count before confirming. You can stop regeneration or delete only the others. Problems, marks, chats and notes stay in place. Choose **Undo** to restore the batch.
- **Progress you can see.** Finding problems and writing explanations line up under "Jobs in progress", two at a time. Each job shows its place in line and how long it has been running, and after one has finished, how long they usually take. Finished jobs fold away; "Clear" removes them all at once. A problem in the list that has no explanation yet has a "Generate explanation" button on the right.
- **The same screen as the reader.** Workbook mode is a mode of the reader: the top bar, the right panel and the left drawer work as they do for papers. The right panel has three tabs, "PDF", "Ask AI" and "Notes"; "Problems" at top left (shortcut T) opens the problem list.
- **Select text to mark it or ask about it.** Drag across the explanation in the "Understand" step to get the same toolbar as in papers: highlight, note, workbook notes, question, translate, Ask AI, original and copy. Highlights and notes are saved with the document and grouped by problem and step in the "Notes" tab. "Original" shows the problem text as read from the book, in the book's own language.
- **Go back from a note.** Click a note to jump to its step; in reading mode, the click opens workbook mode. The text sits on a white page, as papers do. EPUB export leaves out highlights and notes made in workbook mode.
- **Ask AI.** This is the reader's chat. A question automatically includes the current problem and the step you are looking at; the "Current problem" tag above the input shows which problem is attached, and its × leaves it out this time. The "Why?" questions and answers saved for each problem earlier are moved into the chat, one conversation per problem.
- **Pictures, starting from the basics.** The AI writes the explanation step by step. It uses 2D and 3D graphs, everyday comparisons, tables and worked equations to show where each formula comes from, looks at how its own drawings turned out and corrects them. Each step appears as soon as it is ready; a problem usually takes a few minutes. Making explanations needs the desktop app and a model that can see pictures: Claude Code, Codex, OpenCode, Antigravity, DeepSeek Harness or an API. A pay-per-use API is called dozens of times per explanation, so the next problem is never made ahead with one. Reading them does not.
- **Try it yourself.** Drag a slider, or a point on the graph itself, and the drawing, the equations and the numbers in the text change together. Turn 3D drawings by dragging them. Some steps ask what you expect before showing the result. Others ask you to move the drawing until it matches a target, with "Show answer" if you get stuck.
- **Know every letter.** What each letter in an equation means is written right below it, in the same colour. When you meet the letter again, point at it or tap it to see its meaning. Key equations are also split into named pieces; point at a piece and the drawing keeps only its colour.
- **Manage explanations.** Open "Manage explanations" from the problem list. Search, tick several (hold Shift for a range), then redo or delete them together, or use "Delete all". You can undo a deletion right away and restore it from the trash for 30 days. Problems, O / △ / X marks, chats and notes stay as they are. When redoing one, you can say what you want, such as "use more 3D graphs".
- **Go back to an earlier version.** The "…" menu at the top right of an explanation lets you redo it or look at earlier versions (up to 20) and switch back. Explanations made with version 1.7 or earlier are no longer shown and need to be made again; "Manage explanations" can remove the old files.
- **See how it was made.** The AI and reasoning effort behind an explanation are shown at the bottom of the page. Click them (or "How it was made" in the "…" menu) for the time it took and, step by step, what the AI did, what the app asked it to fix and what it said along the way. You can follow an explanation while it is being made, and see how far a failed one got.
- **Change an explanation from the chat.** In "Ask AI", say "explain this step more simply" or "add a 3D graph here". The AI edits the explanation itself, checks how it looks and then answers, and the page updates at once. "View" and "Undo" appear below the answer, and you can reapply an undone change. This needs a model that can see pictures.
- **Pick the model and reasoning effort.** The model button in the top bar switches between Claude, GPT and any other configured model, and sets the reasoning effort (higher is slower and uses more quota). The choice is saved per document and used for finding problems and writing explanations.
- **Fix a missing or wrong answer.** If the book has no answer or it was read wrongly, use the "…" menu on the problem, then "Enter answer / Edit answer", and type a choice number or the answer text. Something that is not a problem can be hidden with "Hide this problem".
- **AI explanations can be wrong.** They are written by an AI and there is no printed solution to compare with. The AI checks its numbers with a calculation tool, and the explanation says so when its own answer disagrees with the book's. If a step feels doubtful, check the original book and your textbook.

## Reading with an AI agent

EasyRead ships with a CLI, so agents like Claude Code or Codex can read your notes and questions in a conversation, write answers next to the right paragraphs, or translate / re-translate pages themselves. The skill is in [`skill/paper-reading/SKILL.md`](../skill/paper-reading/SKILL.md); put that folder in `~/.claude/skills/` or `~/.codex/skills/`.

To have an agent explain a paper in depth rather than only translate it — reconstruct where the authors actually started, make the key formulas concrete enough to work through by hand, then check where the conclusions stop holding — use [`skill/paper-xray/SKILL.md`](../skill/paper-xray/SKILL.md). It reads the same `library/<ID>/` and writes its findings as discussion entries anchored to the paragraphs they belong to.

```bash
easyread list                          # list the library
easyread import paper.pdf              # or an arXiv ID / link
easyread status ID                     # progress, your edits, notes, open questions
easyread discuss ID --from answers.json   # write discussion into the margin
easyread export ID                     # export single-file offline HTML
```

See `easyread --help` for all commands and [docs/data-format.md](data-format.md) for the data format.

## FAQ

**Does it cost anything?** EasyRead is free and open source. Translation uses your own model: Claude Code / Codex use your existing subscription, local and free-tier models cost nothing, paid APIs bill per use.

**Changed too many settings and want the defaults back?** Each settings tab has **Reset this tab** at the bottom (on the Model tab it is **Reset translation settings**), which restores only that tab; on Reading and Keyboard shortcuts it takes effect when you click **Save**. **Reset all settings** at the bottom of the dialog restores layout, theme, reading tools, keyboard shortcuts, sidebar display and translation settings in one go, and sets the translation language back to following the interface language. Your models and API keys, library location and interface language are kept, and your papers and notes are not affected.

**Where is my data? Is anything uploaded?** By default, files stay on your machine: `data\library\` inside the install folder for the Windows installer (1.3.1 and earlier used `~/EasyRead`; the first launch after upgrading moves it over), `library/` in the project folder when run from source, `~/EasyRead/library/` after pip install. One folder per paper holds the original PDF, page images and JSON files. Settings → Library location can move the library to your synced folder; your cloud drive client then handles uploads and syncing. Translation and AI questions send the relevant content to the model you chose.

**Can I read offline or share a paper?** Yes. Right-click a paper and choose **More → Export → Export offline HTML** (or `easyread export ID`) for a single-file web page. The recipient doesn't need EasyRead: double-click to open it in a browser with the translation, equations, page images, your highlights and notes, bilingual view and the original-page panel all working. Page images are embedded, so the file is not small (about 10 MB for a 27-page paper). New highlights made in the offline copy stay in that browser; to bring them back, use "Export my changes" under About in the left drawer and run `easyread merge ID --from export.json`.

To publish on a site such as GitHub Pages, use `easyread demo ID --out DIR`: images are saved as separate files and loaded on demand, and AI chats are included (read-only).

**Can it translate into languages other than Chinese?** Yes: Simplified and Traditional Chinese, English (for papers written in other languages), Japanese, Korean, Spanish, French, German and Italian are available. By default papers are translated into the interface language (Korean for the Korean interface, Chinese for the Chinese one) and follow it when you switch; to fix one language, choose it under Settings → General → Translate into, or pick one in the import dialog. You can also read the English original. Interface language is independent: choose Chinese, English or Korean under Settings → General → Language.

## Development

The reader uses HTML, CSS and JavaScript. After editing the note toolbar source, run `npm run build:editor`. See the [contribution guide](../CONTRIBUTING.md).

```bash
python -m unittest discover tests         # unit tests
node tests/e2e.cjs library/<paper-id>     # browser end-to-end test (needs Playwright and a translated paper)
```

Design notes in [docs/design.md](design.md), changes in [CHANGELOG.md](../CHANGELOG.md) (both in Chinese).

## License

MIT. Math rendering by [KaTeX](https://katex.org) (MIT).

The demo paper is Rafailov et al., *Direct Preference Optimization: Your Language Model is Secretly a Reward Model* ([arXiv:2305.18290](https://arxiv.org/abs/2305.18290), CC BY 4.0). The Chinese translation was generated by EasyRead using Claude; highlights and notes in the demo are examples.

Screenshots use a demonstration library. The Japanese sample translates the abstract; highlights, notes and the English AI answer are illustrative examples.

## Contributors

- [@Wang-auspicious](https://github.com/Wang-auspicious) — Electron desktop packaging and release workflow; the paper-xray deep-reading skill ([#40](https://github.com/Edwardxlai/easyread/pull/40)); the in-depth answer style in Ask AI ([#41](https://github.com/Edwardxlai/easyread/pull/41))
- [@bisuwuss-netizen](https://github.com/bisuwuss-netizen) — missing PDF dependency in desktop builds, two-column page locating; Markdown tables and blockquotes in Ask AI and notes; model JSON parsing, academic reading prompts and parallel paper translation ([#64](https://github.com/Edwardxlai/easyread/pull/64), one paper by default, optionally up to four)
- [@MeshedPoto](https://github.com/MeshedPoto) — PDFium errors during parallel translation, cross-column page highlights, macOS desktop reliability, HTTPS certificates and streaming fixes; ASD-STE100 Chinese answers and math rendering in v1.3; figure cropping fixes in v1.3.1 ([#22](https://github.com/Edwardxlai/easyread/pull/22))
- [@Lzy22301093](https://github.com/Lzy22301093) — malformed table validation and rendering resilience ([#17](https://github.com/Edwardxlai/easyread/pull/17))
- [@NGman-s](https://github.com/NGman-s) — pages that only continue the previous paragraph no longer reported as failed translations ([#30](https://github.com/Edwardxlai/easyread/pull/30))
- [@TWwWT1](https://github.com/TWwWT1) — patches for memory blow-up when importing cropped-page PDFs ([#28](https://github.com/Edwardxlai/easyread/issues/28)) and for papers stuck loading on open ([#35](https://github.com/Edwardxlai/easyread/issues/35))
- [@kevin9327](https://github.com/kevin9327) — apostrophes in page metadata no longer truncate titles and author names ([#37](https://github.com/Edwardxlai/easyread/pull/37))
- [@Zhoushuren12](https://github.com/Zhoushuren12) — the library list no longer jumps while refreshing in the background ([#43](https://github.com/Edwardxlai/easyread/pull/43))
- [@02Ychase](https://github.com/02Ychase) — translating papers with code listings no longer fails whole batches ([#44](https://github.com/Edwardxlai/easyread/pull/44)); deleting a paper mid-translation no longer stalls the background queue ([#56](https://github.com/Edwardxlai/easyread/pull/56))
- [@88lin](https://github.com/88lin) — figures display at their size on the original page instead of always filling the column ([#47](https://github.com/Edwardxlai/easyread/pull/47))
