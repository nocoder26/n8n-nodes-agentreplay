# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-05-16

### Added

- `AgentReplay Trace` node (programmatic style) that captures a workflow run and
  POSTs it to the AgentReplay backend, outputting a shareable `replayUrl`.
- `AgentReplay API` credential (API-key bearer auth) with a `GET /health`
  credential test.
- Two capture modes: **Input Only** and **Upstream Snapshot** (best-effort
  previous-node capture using only stable public n8n APIs).
- OpenTelemetry-GenAI-compatible trace schema (`trace-schema.ts`).
- `passThrough` toggle, `continueOnFail` support, custom JSON metadata, and a
  dependency-free RFC 9562 UUIDv7 generator.
- Importable demo workflow (`demo/workflow.json`) and end-to-end testing guide
  (`scripts/local-test.md`).

### Known limitations

- Full multi-node upstream capture and true host n8n runtime-version reporting
  require host APIs not available to community nodes; tracked in the v1 roadmap.
  `source_version` reports this package's version.

[0.1.0]: https://github.com/sharadselvam/n8n-nodes-agentreplay/releases/tag/v0.1.0
