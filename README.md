<p align="center"><img src="docs/images/forma.png" width="76" alt="Forma logo"></p>

# Forma

Forma is a self-hosted AI workspace for people who want to keep working on what a model produces. Turn a conversation into an editable document, an interactive chart, a layered image or a React site. Keep the work and its revisions on your own server.

[Quick start](#quick-start) · [How it works](#how-it-works) · [Portuguese user guide](docs/guide.pt-BR.md) · [AGPL-3.0](LICENSE)

![Forma displaying a line chart of monthly revenue and expenses with controls for viewing the data and exporting a PNG](docs/images/chart.png)

*An example with illustrative data. Switch to Data to inspect the six rows or change the chart type without another model call.*

## Why choose Forma?

Forma is a good fit when a first draft is only the beginning. A typical chat workflow leaves you copying answers into several other tools. Forma keeps the conversation and the editable result together.

| When you want to… | What you can do in Forma |
| --- | --- |
| Revise a brief | Edit individual blocks alongside the chat. Open an earlier revision and save it as a new version without losing later work. |
| Check a chart | Inspect the underlying rows, switch chart types and download the data as CSV or the visualization as PNG. |
| Fix part of an image | Paint a mask, send the selection to ComfyUI and drag a divider to compare versions. Bring the result back into chat. |
| Build a small web app | Ask for a React site, edit its TypeScript files and preview the rebuild. Each revision keeps its files, dependencies and tests together. |
| Change inference providers | Point the gateway at another compatible endpoint while keeping projects and files on the same instance. |

The trade-off is operational work. You run the server, choose compatible models and maintain backups. A hosted assistant is simpler if you want a managed service with models included.

## Quick start

Install [Bun](https://bun.sh/) and start an OpenAI-compatible Chat Completions endpoint with streaming and tool calling. For image generation and editing, also run [ComfyUI](https://github.com/Comfy-Org/ComfyUI) with the models and nodes referenced in [workflows](workflows). Forma does not download model weights or start inference servers.

```sh
git clone https://github.com/patrickporto/forma.git
cd forma
bun install --frozen-lockfile
cp .env.example .env
bun run dev
```

Open [localhost:3197](http://127.0.0.1:3197). The development command builds the browser app and starts the gateway.

> [!IMPORTANT]
> Create the first account locally before making the server reachable by others. That account becomes the administrator. Review guest access in **Settings → Instance** and use HTTPS for network access.

![A new Forma conversation with sidebar shortcuts for search, artifacts and projects](docs/images/workspace.png)

### Try a first project

1. Open **Projects** and create a workspace for a monthly report.
2. In a new chat, ask “Plot revenue and expenses as a line chart. January: 12000 and 9000. February: 15500 and 11500. March: 14600 and 10300.”
3. Open **Data** to check the numbers. Export a CSV or switch back to the chart to save a PNG.
4. Ask for a short report as a document. Open it in **Artifacts** and edit the draft alongside the conversation.

The screenshots use a simulated model response in a fresh instance. Tool selection depends on your model.

## Configuration

Edit [`.env`](.env.example) before starting the server or configure providers in **Settings → Instance**. Saved instance settings take precedence over environment variables.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3197` | Gateway port |
| `LLM_URL` | `http://127.0.0.1:11434/v1` | OpenAI-compatible API base URL |
| `LLM_KEY` | Unset | Provider credential, if required |
| `MODELS` | Auto-discover via `GET /models` | Comma-separated model IDs |
| `VISION` | Enabled | Set to `false` for text-only models |
| `COMFY_URL` | `http://127.0.0.1:8188` | ComfyUI server |
| `CHECKPOINT` | Unset | Select an installed SDXL checkpoint to use the SDXL workflows |

If the model list is empty, check the base URL and credentials or set `MODELS` explicitly. If an image job fails, compare the workflow loader names with the files installed on your ComfyUI server.

## How it works

The React client talks to a Bun and Elysia gateway. The gateway handles accounts, persists work in SQLite and coordinates model calls and media jobs. The local image worker runs one job at a time and requeues interrupted jobs on startup. Run one gateway instance per data directory.

- **Storage.** Stop the server before backing up `data/`. Include `data/instance.key` if present. It is required to decrypt saved credentials. ComfyUI may retain separate copies of media.
- **Privacy.** Self-hosting gives you control over storage and routing. Remote model providers, embeddings, web search and MCP tools can receive content. Choose local endpoints and review enabled integrations for sensitive work.
- **Browser access.** Install Forma as a PWA over HTTPS or localhost. History and inference still require a connection to the server.

## Development

```sh
bun run check
bun test
bun run build
```

For an end-to-end chart test, run `bun test-charts.ts` after building. It uses a temporary database, a simulated provider and Chromium at `/usr/bin/chromium`.

When [reporting a bug](https://github.com/patrickporto/forma/issues), include the steps to reproduce it, your Bun version and the provider type. Remove credentials and private prompts from logs and screenshots.
