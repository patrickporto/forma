<p align="center"><img src="docs/images/forma.png" width="76" alt="Forma logo"></p>

# Forma

Forma is a self-hosted AI workspace for people who want to keep working on what a model produces. Turn a conversation into an editable document, an interactive chart, a layered image or a React site. Keep the work and its revisions on your own server.

[Quick start](#quick-start) · [How it works](#how-it-works) · [Inside artifacts](docs/artifacts.md) · [Hardware](#hardware) · [AGPL-3.0](LICENSE)

![Forma displaying a line chart of monthly revenue and expenses with controls for viewing the data and exporting a PNG](docs/images/chart.png)

*An example with illustrative data. Switch to Data to inspect the six rows or change the chart type without another model call.*

## Artifacts are the heart of Forma

An **artifact** is a piece of work you can reopen independently of the message that produced it. Start with a prompt, upload a file or create a document directly in the library. The conversation records how you got there. The artifact gives you a place to continue.

Imagine publishing a project proposal on Friday. On Monday you revise the budget by hand and ask the model to rewrite the summary. Your reader can keep seeing Friday’s version while you work. When the revision is ready, publish it at the same URL. You can even switch back.

- **In chat**, open the side panel to edit a document alongside the discussion and bring its latest revision into context.
- **In the library**, search indexed text, tag items and group work from different projects without changing the instructions sent to the model.
- **In a browser**, bookmark a specific document revision privately or explicitly publish a selected version for readers.

[Explore the artifact lifecycle, storage and publishing diagrams →](docs/artifacts.md)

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

On Linux or macOS with Git, curl, Bash and unzip, run the following as your regular user.

```sh
curl -fsSL https://raw.githubusercontent.com/patrickporto/forma/main/install.sh | sh
```

[Review the installer](install.sh) before running it. It installs Bun from bun.sh if missing, clones into `~/forma`, installs locked dependencies, creates a private `.env`, builds the app and starts it in the foreground. It refuses to overwrite an existing directory. For another location or port, replace the final `sh` with `FORMA_DIR="$HOME/forma-demo" PORT=4200 sh`. To restart later, run `cd ~/forma && bun run dev`.

### Manual installation and inference services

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

## Hardware

You can run the Forma gateway on a different machine from the models. **No dedicated GPU is required on the gateway.** These are planning estimates for light use, not benchmarked minimums.

| Workload | Suggested starting point |
| --- | --- |
| Forma with remote inference | 2 CPU cores, 4 GB RAM and 3 GB free disk for the checkout, dependencies and build. Reserve additional space for uploads, revisions and backups. |
| Forma plus a local 7–8B chat model | Start with 4 CPU cores and 16 GB system RAM for a 4-bit model with a modest context. CPU inference is possible with a compatible runtime. An 8 GB GPU can accelerate some configurations. |
| Local image generation | For SDXL at 1024 × 1024, budget 16 GB system RAM, 8–12 GB VRAM and at least 20 GB free for ComfyUI and model files. Select the SDXL workflow with `CHECKPOINT`. |
| Larger image or video workflows | Check the exact loaders in [workflows](workflows) and the model publisher’s requirements. The SDXL estimate does not cover the default Qwen workflows or video generation. |

Long contexts, simultaneous jobs and larger batches increase memory use. If your chat and media models stay loaded together, budget for both. On unified-memory systems they share the same physical memory.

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

### Music rendering

Forma uses ACE Music Flash to generate audio codes. With [ComfyUI PR 18535](https://github.com/Comfy-Org/ComfyUI/pull/18535) or newer, put the [YuE2 checkpoint](https://huggingface.co/Comfy-Org/YuE2/resolve/main/checkpoints/yue2_3b_int8_convrot.safetensors) alongside ACE in ComfyUI’s `models/checkpoints`. Restart ComfyUI after updating its nodes. No custom nodes are required.

- `MUSIC_RENDERER=auto` (default) checks the native bridge, latent node and checkpoint before each submission. If discovery fails, the job uses ACE alone. A failed render is never submitted a second time automatically.
- `MUSIC_RENDERER=yue2` requires the hybrid workflow. `MUSIC_RENDERER=ace` uses ACE alone.
- `YUE2_MODEL` and `ACE_MUSIC_MODEL` override checkpoint names relative to the checkpoints directory.

YuE2 conditions directly on ACE codes and supplies the duration, sampler model and VAE. The player shows the selected renderer. Old MP3 files do not contain the original code tensor and are left unchanged.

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
