import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class AgentReplayApi implements ICredentialType {
	name = 'agentReplayApi'; // camelCase — must match credential references everywhere

	displayName = 'AgentReplay API';

	documentationUrl = 'https://github.com/sharadselvam/n8n-nodes-agentreplay#credentials';

	icon: Icon = {
		light: 'file:../nodes/AgentReplayTrace/agentReplay.svg',
		dark: 'file:../nodes/AgentReplayTrace/agentReplay.dark.svg',
	};

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Your AgentReplay API key. Create one at https://agentreplay.dev.',
		},
		{
			displayName: 'Backend URL',
			name: 'backendUrl',
			type: 'string',
			default: 'https://agentreplay.dev/api',
			required: false,
			description: 'AgentReplay backend URL. Override only for self-hosted instances.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.backendUrl}}',
			url: '/health',
			method: 'GET',
		},
	};
}
