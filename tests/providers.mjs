import { createServer } from 'node:http';
const { ask, listModels } = await import(new URL('../wordtrail/providers.js', import.meta.url));
const sse = (chunks) => chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n';
const cases = {
  json: [200, 'application/json', JSON.stringify({ choices: [{ message: { content: 'hello' } }] })],
  stream: [200, 'text/event-stream', sse([{ choices: [{ delta: { role: 'assistant' } }] }, { choices: [{ delta: { content: 'hel' } }] }, { choices: [{ delta: { content: 'lo' } }] }])],
  parts: [200, 'application/json', JSON.stringify({ choices: [{ message: { content: [{ type: 'text', text: 'hello' }] } }] })],
  page: [200, 'text/html', '<!DOCTYPE html><html>dashboard</html>'],
  plain: [200, 'text/plain', 'OK secret-key-123 running'],
  empty: [200, 'application/json', ''],
  errorInside: [200, 'application/json', JSON.stringify({ error: { message: 'no credit' } })],
  denied: [401, 'application/json', JSON.stringify({ error: { message: 'bad key' } })]
};
let sent;
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    sent = body;
    const [status, type, out] = cases[req.url.split('/')[1]];
    res.writeHead(status, { 'content-type': type });
    res.end(out);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
for (const name of Object.keys(cases)) {
  const customBase = `http://127.0.0.1:${server.address().port}/${name}`;
  try {
    console.log(name.padEnd(12), '->', await ask({ provider: 'custom', key: 'secret-key-123', model: 'm', customBase }, 's', 'u'));
  } catch (e) {
    console.log(name.padEnd(12), '!!', e.message);
  }
}
console.log('asks for no streaming:', JSON.parse(sent).stream === false);
server.close();
