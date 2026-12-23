# [MCP_SERVERS]

MCP servers of each plugin. Claude Code and Codex read `.mcp.json`, Antigravity reads `mcp_config.json`.

| [INDEX] | [SERVER]              | [PLUGIN]   | [PURPOSE]                                    | [ADDRESS]                              | [ANTIGRAVITY] |
| :-----: | :-------------------- | :--------- | :------------------------------------------- | :------------------------------------- | :------------ |
|  [01]   | `atelier`             | `adobe`    | Adobe application control                    | `localhost:7490`                       | Yes           |
|  [02]   | `blender`             | `blender`  | Blender control, files, and API docs         | `127.0.0.1:7492/blender-mcp`           | Yes           |
|  [03]   | `mcp-for-blender`     | `blender`  | Blender scenes, asset search, and generation | `127.0.0.1:7492/mcp-for-blender`       | Yes           |
|  [04]   | `unreal-mcp`          | `cpp`      | Unreal Editor control                        | `127.0.0.1:8000/mcp`                   | Disabled      |
|  [05]   | `excalidraw`          | `design`   | Excalidraw diagrams                          | `mcp.excalidraw.com`                   | Yes           |
|  [06]   | `figma`               | `design`   | Figma design reads and writes                | `mcp.figma.com/mcp`                    | Yes           |
|  [07]   | `voicebox`            | `media`    | Speech generation                            | `127.0.0.1:17493/mcp`                  | Yes           |
|  [08]   | `rhino-mcp-platform`  | `rhino`    | Rhino and Grasshopper 2 control              | `127.0.0.1:7492/rhino-mcp-router`      | Yes           |
|  [09]   | `awwwards`            | `search`   | Award-winning site search and analysis       | `127.0.0.1:7492/awwwards-mcp`          | Yes           |
|  [10]   | `claudeCodeDocs`      | `search`   | Claude Code documentation                    | `code.claude.com/docs/mcp`             | Yes           |
|  [11]   | `colab`               | `search`   | Google Colab runtimes and code runs          | `127.0.0.1:7493/mcp/colab`             | In `tool`     |
|  [12]   | `geminiApiDocs`       | `search`   | Gemini API documentation                     | `gemini-api-docs-mcp.dev`              | No            |
|  [13]   | `github`              | `search`   | GitHub repositories, issues, and Actions     | `api.githubcopilot.com/mcp`            | No            |
|  [14]   | `googleDeveloperDocs` | `search`   | Google developer documentation               | `127.0.0.1:7493/mcp/docs`              | Yes           |
|  [15]   | `notebook`            | `search`   | NotebookLM notebooks and sources             | `127.0.0.1:7493/mcp/notebook`          | Yes           |
|  [16]   | `openaiDeveloperDocs` | `search`   | OpenAI developer documentation               | `developers.openai.com/mcp`            | Yes           |
|  [17]   | `raindrop`            | `search`   | Raindrop bookmarks                           | `api.raindrop.io/rest/v2/ai/mcp`       | No            |
|  [18]   | `atuin`               | `terminal` | Shell history and output                     | `atuin mcp`                            | Yes           |
|  [19]   | `aws-mcp`             | `tool`     | AWS API calls and documentation              | `127.0.0.1:7492/mcp-proxy-for-aws-cli` | Yes           |
|  [20]   | `derang`              | `tool`     | Debugger sessions                            | `derang`                               | Yes           |
|  [21]   | `drive`               | `tool`     | Google Drive files                           | `127.0.0.1:7493/mcp/drive`             | Yes           |
|  [22]   | `parallels`           | `tool`     | Parallels virtual machines                   | `127.0.0.1:7492/pdfm-mcp`              | Yes           |
|  [23]   | `rasad`               | `tool`     | Control of macOS applications except Adobe   | `localhost:7491`                       | Yes           |
|  [24]   | `raycast`             | `tool`     | Raycast commands and extensions              | `127.0.0.1:8267/mcp`                   | No            |
|  [25]   | `superhuman-mail`     | `tool`     | Superhuman mail and calendar                 | `mcp.mail.superhuman.com/mcp`          | Yes           |
