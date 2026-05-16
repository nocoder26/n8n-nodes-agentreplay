# Local end-to-end testing

Two paths. **Path A (`npm run dev`) is recommended** — the `@n8n/node-cli` starter
provides it and it spins up n8n with this node linked + hot-reload. Path B is the
manual `npm link` fallback if `npm run dev` is unavailable in your environment.

---

## Path A — `npm run dev` (recommended)

```bash
# From the repo root
npm install
npm run dev
```

`n8n-node dev` compiles the node, links it into a managed n8n instance, and
launches n8n with hot-reload. When it prints the local URL, open it (default
http://localhost:5678).

---

## Path B — manual npm link (fallback)

```bash
# 1. Build the package
npm run build

# 2. Register the package globally
npm link

# 3. Link it into your n8n install directory
mkdir -p ~/.n8n/custom
cd ~/.n8n/custom
npm init -y          # only if package.json does not exist yet
npm link n8n-nodes-agentreplay

# 4. Start n8n
npx n8n start

# 5. Open http://localhost:5678
```

---

## Verify the node (either path)

1. In the node palette, search **"AgentReplay Trace"** — it should appear
   (icon: indigo timeline + replay arrow).
2. Create credentials → **AgentReplay API**:
   - **API Key**: any test key your AgentReplay backend accepts.
   - **Backend URL**: leave as `https://agentreplay.dev/api`, or point at your
     local FastAPI service (e.g. `http://localhost:8000`).
   - Click **Test** — it issues `GET {backendUrl}/health` and must return `200`.
3. Import the demo: **Workflows → Import from File →** `demo/workflow.json`.
4. Open the **AgentReplay Trace** node and select the credential you created
   (the imported credential id is a placeholder and will be unset).
5. Click **Test workflow**.

### Expected result

- **Call LLM Tool** turns **red** (HTTP 500) but the run continues because the
  node is set to *Continue (using error output)*.
- **AgentReplay Trace** executes, POSTs the trace to `{backendUrl}/traces`, and
  its output item contains a **`replayUrl`** (plus the passed-through input when
  *Pass Through Input* is on).
- Opening that `replayUrl` shows the run timeline with the failed step
  highlighted — that is the whole pitch.

### Troubleshooting

- **Node not in palette** → ensure `dist/` exists (`npm run build`) and, for
  Path B, that `~/.n8n/custom/package.json` links `n8n-nodes-agentreplay`.
- **Credential test fails** → confirm the backend is reachable and
  `GET {backendUrl}/health` returns `200`.
- **`replayUrl` missing / node errored** → enable *Continue On Fail* on the
  AgentReplay Trace node to see the captured `error` message in the output, or
  check the n8n execution log for the POST response body.
