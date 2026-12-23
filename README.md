# [ZINAFZAR]

Zinafzar (زین‌افزار, weaponry) holds plugins, skills, and their marketplace for Claude Code, Codex, and Antigravity.

```text
zinafzar/
├── .claude-plugin/   # Marketplace, written by nx sync from plugins/
├── plugins/          # Plugins, shared or per host
├── libs/             # TypeScript packages the plugins and Nx tooling import
├── products/         # Nx plugins that build and install Claude Code plugins
├── tests/
└── docs/             # Guidelines and standards
```

```sh
pnpm install
pnpm exec nx run-many -t build
pnpm exec vitest run
claude plugin marketplace add bsamiee/zinafzar
```
