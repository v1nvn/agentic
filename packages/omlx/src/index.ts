#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { shutdownOnSignals } from '@v1nvn/agentic-core';

import { createServer } from './server.ts';

const server = createServer();
const transport = new StdioServerTransport();

await server.connect(transport);

shutdownOnSignals([server]);
