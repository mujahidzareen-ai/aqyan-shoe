import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
await import('./build.mjs');
const worker = (await import('../dist/server/index.js')).default;
const sqlite = new DatabaseSync(':memory:');
sqlite.exec(await readFile(new URL('../drizzle/0001_store.sql', import.meta.url), 'utf8'));
const database = { prepare(sql) {
  return { bind(...params) {
    const statement = sqlite.prepare(sql);
    return {
      run: async () => statement.run(...params),
      first: async () => statement.get(...params),
      all: async () => ({ results: statement.all(...params) })
    };
  } };
} };
const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
};
const port = Number(arg('--port') ?? process.env.PORT ?? 4173);
const host = arg('--host') ?? '0.0.0.0';
createServer(async (incoming, outgoing) => {
  try {
    const origin = 'http://' + (incoming.headers.host || 'localhost:' + port);
    const hasBody = !['GET', 'HEAD'].includes(incoming.method);
    const request = new Request(origin + incoming.url, {
      method: incoming.method, headers: incoming.headers,
      body: hasBody ? Readable.toWeb(incoming) : undefined, duplex: hasBody ? 'half' : undefined
    });
    const response = await worker.fetch(request, { DB: database });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch {
    outgoing.writeHead(500).end('Preview error');
  }
}).listen(port, host, () => console.log('AQYAN Shoe preview listening on port ' + port));
