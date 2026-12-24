# [MCP_SERVERS]

MCP servers of each plugin, by category folder in `plugins/`. Claude Code and Codex read `.mcp.json`, Antigravity reads `mcp_config.json`. Antigravity takes `geminiApiDocs` from its own `gemini-api` plugin. Servers without a plugin sit in `plugins/design/.mcp.json`, which no harness loads.

| [INDEX] | [SERVER]              | [PLUGIN]   | [CATEGORY]     | [PURPOSE]                              | [ADDRESS]                              |
| :-----: | :-------------------- | :--------- | :------------- | :------------------------------------- | :------------------------------------- |
|  [01]   | `derang`              | `code`     | `coding`       | Debugger sessions                      | `derang`                               |
|  [02]   | `unreal-mcp`          | `cpp`      | `coding`       | Unreal Editor control                  | `127.0.0.1:8000/mcp`                   |
|  [03]   | `github`              | `github`   | `coding`       | GitHub repositories, issues, Actions   | `api.githubcopilot.com/mcp`            |
|  [04]   | `excalidraw`          | None       | `design`       | Excalidraw diagrams                    | `mcp.excalidraw.com`                   |
|  [05]   | `figma`               | None       | `design`       | Figma design reads and writes          | `mcp.figma.com/mcp`                    |
|  [06]   | `atelier`             | `adobe`    | `design`       | Adobe application control              | `localhost:7490`                       |
|  [07]   | `blender`             | `blender`  | `design`       | Blender control, files, and API docs   | `127.0.0.1:7492/blender-mcp`           |
|  [08]   | `mcp-for-blender`     | `blender`  | `design`       | Blender scenes, assets, and generation | `127.0.0.1:7492/mcp-for-blender`       |
|  [09]   | `voicebox`            | `media`    | `design`       | Speech generation                      | `127.0.0.1:17493/mcp`                  |
|  [10]   | `rhino-mcp-platform`  | `rhino`    | `design`       | Rhino and Grasshopper 2 control        | `127.0.0.1:7492/rhino-mcp-router`      |
|  [11]   | `colab`               | `google`   | `productivity` | Google Colab runtimes and code runs    | `127.0.0.1:7493/mcp/colab`             |
|  [12]   | `drive`               | `google`   | `productivity` | Google Drive files                     | `127.0.0.1:7493/mcp/drive`             |
|  [13]   | `superhuman-mail`     | `google`   | `productivity` | Superhuman mail and calendar           | `mcp.mail.superhuman.com/mcp`          |
|  [14]   | `awwwards`            | `search`   | `productivity` | Award-winning site search and analysis | `127.0.0.1:7492/awwwards-mcp`          |
|  [15]   | `claudeCodeDocs`      | `search`   | `productivity` | Claude Code documentation              | `code.claude.com/docs/mcp`             |
|  [16]   | `geminiApiDocs`       | `search`   | `productivity` | Gemini API documentation               | `gemini-api-docs-mcp.dev`              |
|  [17]   | `googleDeveloperDocs` | `search`   | `productivity` | Google developer documentation         | `127.0.0.1:7493/mcp/docs`              |
|  [18]   | `notebook`            | `search`   | `productivity` | NotebookLM notebooks and sources       | `127.0.0.1:7493/mcp/notebook`          |
|  [19]   | `openaiDeveloperDocs` | `search`   | `productivity` | OpenAI developer documentation         | `developers.openai.com/mcp`            |
|  [20]   | `raindrop`            | `search`   | `productivity` | Raindrop bookmarks                     | `api.raindrop.io/rest/v2/ai/mcp`       |
|  [21]   | `aws-mcp`             | `machine`  | `system`       | AWS API calls and documentation        | `127.0.0.1:7492/mcp-proxy-for-aws-cli` |
|  [22]   | `parallels`           | `machine`  | `system`       | Parallels virtual machines             | `127.0.0.1:7492/pdfm-mcp`              |
|  [23]   | `rasad`               | `machine`  | `system`       | Mac application control except Adobe   | `localhost:7491`                       |
|  [24]   | `raycast`             | `machine`  | `system`       | Raycast commands and extensions        | `127.0.0.1:8267/mcp`                   |
|  [25]   | `atuin`               | `terminal` | `system`       | Shell history and output               | `atuin mcp`                            |
