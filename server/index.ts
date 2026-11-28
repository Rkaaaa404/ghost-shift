import { createServer } from 'node:http';
import { GET, POST } from '../api/narrate';
import { createRequestListener, readListenConfig } from './http';

const config = readListenConfig(process.env);
if (!config.ok) {
  console.error(config.message);
  process.exit(1);
}

const server = createServer(createRequestListener({ POST, GET }));
server.headersTimeout = 10_000;
server.requestTimeout = 15_000;

server.listen(config.port, config.host, () => {
  console.log(JSON.stringify({ evt: 'server-listen', port: config.port }));
});

let stopping = false;

/** Stops accepting connections, lets running requests finish, then exits. */
function stop(): void {
  if (stopping) return;
  stopping = true;
  server.close(() => process.exit(0));
  server.closeIdleConnections();
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', stop);
process.on('SIGINT', stop);
