// scripts/smoke-test.mts — release gate: against a running compose stack
// (real image, real Postgres, real Ollama), prove the flow every install
// actually depends on — create a note over MCP, find it again, export the
// vault — end to end, nothing mocked. Run via `npm run smoke-test` once
// `docker compose up -d` reports healthy. Pass the app's KYBASE_PUBLIC_URL
// in the test environment too when the app has one configured.
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const BASE_URL = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000';
const SECRET = process.env.KYBASE_SECRET;
const PUBLIC_URL = process.env.KYBASE_PUBLIC_URL?.trim();
if (!SECRET) throw new Error('KYBASE_SECRET must be set for the smoke test');

type ToolResult = { isError?: boolean; content: { type: string; text: string }[] };
type NoteResult = { id?: string; title?: string; url?: string };

async function callTool<T>(client: Client, name: string, args: Record<string, unknown>): Promise<T> {
  const res = (await client.callTool({ name, arguments: args })) as ToolResult;
  if (res.isError) throw new Error(`tool ${name} errored: ${res.content?.[0]?.text}`);
  return JSON.parse(res.content[0].text);
}

function assertNoteUrl(note: NoteResult | undefined, id: string, tool: string): void {
  assert.ok(note, `${tool} did not return the expected note`);
  if (PUBLIC_URL) {
    assert.equal(note.url, `${new URL(PUBLIC_URL).origin}/?note=${id}`, `${tool} note URL`);
  } else {
    assert.ok(!Object.hasOwn(note, 'url'), `${tool} should omit url when KYBASE_PUBLIC_URL is unset`);
  }
}

async function main() {
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/api/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${SECRET}` } },
  });
  const client = new Client({ name: 'smoke-test', version: '1.0.0' });
  await client.connect(transport);
  console.log('connected to MCP endpoint');

  const title = `smoke-test-${Date.now()}`;
  const created = await callTool<NoteResult>(client, 'create_note', { title, content: 'kybase smoke test note' });
  const id = created.id;
  assert.ok(id, 'create_note returns a note ID');
  assertNoteUrl(created, id, 'create_note');
  console.log(`created note ${id}`);

  // type: 'text' — deliberately not semantic/hybrid, which depend on the
  // background embedding job having run by the time this checks; FTS is
  // synchronous with the insert and exercises the same MCP round-trip.
  const found = await callTool<{ results: NoteResult[] }>(client, 'search_notes', { query: title, type: 'text' });
  assertNoteUrl(found.results.find((hit) => hit.id === id), id, 'search_notes');
  console.log('found via search_notes');

  const renamed = await callTool<NoteResult>(client, 'update_note', { id, title: `${title}-renamed` });
  assertNoteUrl(renamed, id, 'update_note after rename');
  const linking = await callTool<NoteResult>(client, 'create_note', {
    title: `${title}-related`, content: `Related: [[${renamed.title}]]`,
  });
  const linkingId = linking.id;
  assert.ok(linkingId, 'create_note returns a note ID for the linking note');

  const appended = await callTool<NoteResult>(client, 'append_to_note', { id, content: 'Append smoke test paragraph' });
  assertNoteUrl(appended, id, 'append_to_note');
  const replaced = await callTool<NoteResult>(client, 'replace_in_note', {
    id, find: 'Append smoke test paragraph', replace: 'Revised smoke test paragraph',
  });
  assertNoteUrl(replaced, id, 'replace_in_note');
  const get = await callTool<NoteResult & { linked_notes: NoteResult[] }>(client, 'get_note', { id: linkingId, resolve_links: true });
  assertNoteUrl(get, linkingId, 'get_note');
  assertNoteUrl(get.linked_notes.find((note) => note.id === id), id, 'get_note linked note');
  const list = await callTool<{ notes: NoteResult[] }>(client, 'list_notes', {});
  assertNoteUrl(list.notes.find((note) => note.id === id), id, 'list_notes');
  const backlinks = await callTool<{ results: NoteResult[] }>(client, 'get_backlinks', { id });
  assertNoteUrl(backlinks.results.find((note) => note.id === linkingId), linkingId, 'get_backlinks');
  const neighbors = await callTool<{ neighbors: NoteResult[] }>(client, 'get_neighbors', { id });
  assertNoteUrl(neighbors.neighbors.find((note) => note.title === linking.title), linkingId, 'get_neighbors');
  console.log(PUBLIC_URL ? 'verified note URLs' : 'verified note URLs are omitted');

  const exportRes = await fetch(`${BASE_URL}/api/export`, {
    headers: { Authorization: `Bearer ${SECRET}` },
  });
  if (!exportRes.ok) throw new Error(`GET /api/export failed: ${exportRes.status}`);
  const buf = Buffer.from(await exportRes.arrayBuffer());
  // ZIP local-file-header magic — cheap proof this is a real archive, not an
  // error page or empty body.
  if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) {
    throw new Error(`GET /api/export did not return a zip (${buf.length} bytes)`);
  }
  console.log(`exported vault (${buf.length} bytes)`);

  await client.close();
  console.log('SMOKE TEST PASSED');
}

main().catch((err) => {
  console.error('SMOKE TEST FAILED:', err);
  process.exit(1);
});
