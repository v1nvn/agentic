#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { describeError, shutdownOnSignals } from '@v1nvn/agentic-core';

import { createServer } from './server.ts';

if (process.argv[2] === 'extract') {
  void import('./cli.ts')
    .then(m => m.runExtract(process.argv.slice(2)))
    .then(code => {
      // eslint-disable-next-line n/no-process-exit
      process.exit(code);
    })
    .catch((err: unknown) => {
      process.stderr.write(`${describeError(err)}\n`);
      // eslint-disable-next-line n/no-process-exit
      process.exit(1);
    });
} else {
  const server = createServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);

  shutdownOnSignals([server]);
}
