/**
 * AgentReplay Trace Schema — v1
 *
 * Design goal: clean JSON that maps cleanly to OpenTelemetry GenAI conventions
 * in a future v2 without breaking changes.
 *
 * OpenTelemetry GenAI mapping (planned v2):
 *   - trace_id            -> traceId (W3C trace context format)
 *   - steps[].step_id     -> spanId
 *   - steps[].parent_id   -> parentSpanId
 *   - steps[].type        -> gen_ai.operation.name
 *   - steps[].input       -> gen_ai.prompt or input.value
 *   - steps[].output      -> gen_ai.completion or output.value
 *   - start_ms / end_ms   -> startTimeUnixNano / endTimeUnixNano
 *
 * Today we use snake_case and millisecond timestamps to keep the
 * backend code simple. v2 will add an OTel-compatible alternate transport.
 */

export type TraceStatus = 'success' | 'error' | 'partial';
export type TraceStepStatus = 'success' | 'error';

export interface TraceStep {
	step_id: string;
	parent_id: string | null;
	type: 'node_execution';
	node_name: string;
	node_type: string;
	start_ms: number;
	end_ms: number;
	status: TraceStepStatus;
	input: unknown;
	output: unknown;
	error?: {
		message: string;
		stack?: string;
	};
}

export interface Trace {
	trace_id: string; // UUID v7 generated client-side
	workflow_id: string; // n8n workflowId
	execution_id: string; // n8n executionId
	name: string; // Human-readable
	source: 'n8n';
	source_version: string; // n8n runtime version
	start_ms: number;
	end_ms: number;
	status: TraceStatus;
	steps: TraceStep[];
	metadata: Record<string, unknown>;
}
