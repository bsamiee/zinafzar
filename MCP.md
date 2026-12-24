# [MCP_SERVERS]

MCP servers of each plugin. Claude Code and Codex read `.mcp.json`, Antigravity reads `mcp_config.json`. Antigravity takes `geminiApiDocs` from its own `gemini-api` plugin.

| [INDEX] | [SERVER]              | [PLUGIN]   | [PURPOSE]                                    | [ADDRESS]                              |
| :-----: | :-------------------- | :--------- | :------------------------------------------- | :------------------------------------- |
|  [01]   | `atelier`             | `adobe`    | Adobe application control                    | `localhost:7490`                       |
|  [02]   | `blender`             | `blender`  | Blender control, files, and API docs         | `127.0.0.1:7492/blender-mcp`           |
|  [03]   | `mcp-for-blender`     | `blender`  | Blender scenes, asset search, and generation | `127.0.0.1:7492/mcp-for-blender`       |
|  [04]   | `unreal-mcp`          | `cpp`      | Unreal Editor control                        | `127.0.0.1:8000/mcp`                   |
|  [05]   | `excalidraw`          | `design`   | Excalidraw diagrams                          | `mcp.excalidraw.com`                   |
|  [06]   | `figma`               | `design`   | Figma design reads and writes                | `mcp.figma.com/mcp`                    |
|  [07]   | `voicebox`            | `media`    | Speech generation                            | `127.0.0.1:17493/mcp`                  |
|  [08]   | `rhino-mcp-platform`  | `rhino`    | Rhino and Grasshopper 2 control              | `127.0.0.1:7492/rhino-mcp-router`      |
|  [09]   | `awwwards`            | `search`   | Award-winning site search and analysis       | `127.0.0.1:7492/awwwards-mcp`          |
|  [10]   | `claudeCodeDocs`      | `search`   | Claude Code documentation                    | `code.claude.com/docs/mcp`             |
|  [11]   | `geminiApiDocs`       | `search`   | Gemini API documentation                     | `gemini-api-docs-mcp.dev`              |
|  [12]   | `github`              | `search`   | GitHub repositories, issues, and Actions     | `api.githubcopilot.com/mcp`            |
|  [13]   | `googleDeveloperDocs` | `search`   | Google developer documentation               | `127.0.0.1:7493/mcp/docs`              |
|  [14]   | `notebook`            | `search`   | NotebookLM notebooks and sources             | `127.0.0.1:7493/mcp/notebook`          |
|  [15]   | `openaiDeveloperDocs` | `search`   | OpenAI developer documentation               | `developers.openai.com/mcp`            |
|  [16]   | `raindrop`            | `search`   | Raindrop bookmarks                           | `api.raindrop.io/rest/v2/ai/mcp`       |
|  [17]   | `atuin`               | `terminal` | Shell history and output                     | `atuin mcp`                            |
|  [18]   | `aws-mcp`             | `tool`     | AWS API calls and documentation              | `127.0.0.1:7492/mcp-proxy-for-aws-cli` |
|  [19]   | `colab`               | `tool`     | Google Colab runtimes and code runs          | `127.0.0.1:7493/mcp/colab`             |
|  [20]   | `derang`              | `tool`     | Debugger sessions                            | `derang`                               |
|  [21]   | `drive`               | `tool`     | Google Drive files                           | `127.0.0.1:7493/mcp/drive`             |
|  [22]   | `parallels`           | `tool`     | Parallels virtual machines                   | `127.0.0.1:7492/pdfm-mcp`              |
|  [23]   | `rasad`               | `tool`     | Control of macOS applications except Adobe   | `localhost:7491`                       |
|  [24]   | `raycast`             | `tool`     | Raycast commands and extensions              | `127.0.0.1:8267/mcp`                   |
|  [25]   | `superhuman-mail`     | `tool`     | Superhuman mail and calendar                 | `mcp.mail.superhuman.com/mcp`          |
