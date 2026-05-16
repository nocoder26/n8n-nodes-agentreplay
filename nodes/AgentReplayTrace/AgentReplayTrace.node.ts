import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	ISourceData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { randomBytes } from 'node:crypto';

import type { Trace, TraceStep, TraceStepStatus } from './trace-schema';

/**
 * source_version reports the trace producer's version (this package). The host
 * n8n runtime version is intentionally not used: it is not exposed to community
 * nodes via any stable IExecuteFunctions accessor, and reading it via `process`
 * is forbidden by the n8n Cloud lint ruleset. Native runtime-version capture is
 * tracked in the README v1 roadmap. Keep in sync with package.json.
 */
const PACKAGE_VERSION = '0.1.0';

/** RFC 9562 UUIDv7 (48-bit ms timestamp + random), dependency-free. */
function uuidv7(): string {
	const ms = Date.now();
	const bytes = new Uint8Array(16);
	bytes[0] = Math.floor(ms / 0x10000000000) & 0xff;
	bytes[1] = Math.floor(ms / 0x100000000) & 0xff;
	bytes[2] = Math.floor(ms / 0x1000000) & 0xff;
	bytes[3] = Math.floor(ms / 0x10000) & 0xff;
	bytes[4] = Math.floor(ms / 0x100) & 0xff;
	bytes[5] = ms & 0xff;
	bytes.set(randomBytes(10), 6);
	bytes[6] = (bytes[6] & 0x0f) | 0x70; // version 7
	bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10xx
	const hex: string[] = [];
	for (let i = 0; i < 16; i++) {
		hex.push(bytes[i].toString(16).padStart(2, '0'));
	}
	const h = hex.join('');
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Best-effort status: n8n surfaces a failed upstream step as an `error` key on its items. */
function detectStepStatus(execItems: INodeExecutionData[]): TraceStepStatus {
	const hasError = execItems.some(
		(it) => it.json !== null && typeof it.json === 'object' && 'error' in it.json,
	);
	return hasError ? 'error' : 'success';
}

export class AgentReplayTrace implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'AgentReplay Trace',
		name: 'agentReplayTrace',
		icon: { light: 'file:agentReplay.svg', dark: 'file:agentReplay.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["traceName"]}}',
		description: 'Capture this workflow run as a shareable replay URL',
		defaults: {
			name: 'AgentReplay Trace',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'agentReplayApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Trace Name',
				name: 'traceName',
				type: 'string',
				default: '={{$workflow.name}}',
				description: 'Human-readable name shown on the replay page',
			},
			{
				displayName: 'Capture Mode',
				name: 'captureMode',
				type: 'options',
				options: [
					{
						name: 'Input Only',
						value: 'inputOnly',
						description: 'Capture only the items entering this node',
					},
					{
						name: 'Upstream Snapshot',
						value: 'upstream',
						description:
							'Capture the previous node and this node as a two-step trace (best-effort, public APIs only)',
					},
				],
				default: 'upstream',
			},
			{
				displayName: 'Custom Metadata',
				name: 'metadata',
				type: 'json',
				default: '{}',
				description: 'Optional JSON object to attach to the trace',
			},
			{
				displayName: 'Pass Through Input',
				name: 'passThrough',
				type: 'boolean',
				default: true,
				description:
					'Whether to forward the input data on the output. When false, output is { replayUrl } only.',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const credentials = await this.getCredentials('agentReplayApi');
		const backendUrl = (credentials.backendUrl as string) || 'https://agentreplay.dev/api';

		// Build the trace ONCE per node execution (not per item), then attach to each output item.
		let replayUrl: string | undefined;
		let traceError: Error | undefined;

		try {
			const traceName = this.getNodeParameter('traceName', 0) as string;
			const captureMode = this.getNodeParameter('captureMode', 0) as 'upstream' | 'inputOnly';

			const rawMetadata = this.getNodeParameter('metadata', 0) as IDataObject | string;
			let metadata: Record<string, unknown>;
			try {
				metadata =
					typeof rawMetadata === 'string'
						? (JSON.parse(rawMetadata || '{}') as Record<string, unknown>)
						: ((rawMetadata as Record<string, unknown>) ?? {});
			} catch {
				throw new NodeOperationError(this.getNode(), 'Custom Metadata must be valid JSON');
			}

			const node = this.getNode();
			const workflow = this.getWorkflow();
			const startMs = Date.now();
			const steps: TraceStep[] = [];

			// This node's own step — its input items (it forwards them on output).
			const thisStep: TraceStep = {
				step_id: uuidv7(),
				parent_id: null,
				type: 'node_execution',
				node_name: node.name,
				node_type: node.type,
				start_ms: startMs,
				end_ms: startMs,
				status: detectStepStatus(items),
				input: items.map((it) => it.json),
				output: items.map((it) => it.json),
			};

			// Upstream Snapshot: best-effort previous-node capture via public APIs only.
			if (captureMode === 'upstream') {
				try {
					const source = this.getInputSourceData() as ISourceData | undefined;
					if (source?.previousNode) {
						const proxy = this.getWorkflowDataProxy(0);
						const prevItems = proxy.$items(
							source.previousNode,
							source.previousNodeOutput ?? 0,
							source.previousNodeRun ?? 0,
						);
						const prevStep: TraceStep = {
							step_id: uuidv7(),
							parent_id: null,
							type: 'node_execution',
							node_name: source.previousNode,
							// Node type is not exposed for upstream nodes via stable public APIs.
							node_type: 'unknown',
							start_ms: startMs,
							end_ms: startMs,
							status: detectStepStatus(prevItems),
							input: null,
							output: prevItems.map((it) => it.json),
						};
						steps.push(prevStep);
						thisStep.parent_id = prevStep.step_id;
					}
				} catch (captureError) {
					// Degrade gracefully to this-node-only; record why for observability.
					metadata.upstreamCaptureError = (captureError as Error).message;
				}
			}

			steps.push(thisStep);

			const anyError = steps.some((s) => s.status === 'error');
			const allError = steps.every((s) => s.status === 'error');
			const traceStatus = anyError ? (allError ? 'error' : 'partial') : 'success';

			const trace: Trace = {
				trace_id: uuidv7(),
				workflow_id: workflow.id ?? '',
				execution_id: this.getExecutionId(),
				name: traceName || workflow.name || 'Untitled run',
				source: 'n8n',
				source_version: PACKAGE_VERSION,
				start_ms: startMs,
				end_ms: Date.now(),
				status: traceStatus,
				steps,
				metadata,
			};

			const options: IHttpRequestOptions = {
				method: 'POST',
				url: `${backendUrl}/traces`,
				body: trace,
				json: true,
			};

			const response = (await this.helpers.httpRequestWithAuthentication.call(
				this,
				'agentReplayApi',
				options,
			)) as { id: string; url: string };

			replayUrl = response.url;
		} catch (error) {
			traceError = error as Error;
		}

		for (let i = 0; i < items.length; i++) {
			try {
				const passThrough = this.getNodeParameter('passThrough', i) as boolean;

				if (traceError) {
					if (this.continueOnFail()) {
						returnData.push({
							json: { error: traceError.message, replayUrl: null },
							pairedItem: { item: i },
						});
						continue;
					}
					throw new NodeOperationError(this.getNode(), traceError.message, { itemIndex: i });
				}

				const output = passThrough ? { ...items[i].json, replayUrl } : { replayUrl };

				returnData.push({
					json: output,
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw new NodeApiError(this.getNode(), error as JsonObject);
			}
		}

		return [returnData];
	}
}
