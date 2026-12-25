import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const gmail = await readFile(new URL('./gmail.ts', import.meta.url), 'utf8');

test('Gmail SMTP read and write operations have bounded waits', () => {
  assert.ok(gmail.includes('const SMTP_OPERATION_TIMEOUT_MS = 10_000;'));
  assert.ok(gmail.includes('withSmtpTimeout(this.reader.read(), "response")'));
  assert.ok(gmail.includes('withSmtpTimeout(this.writer.write(this.encoder.encode(command + "\\r\\n")), "write")'));
  assert.ok(gmail.includes('Gmail SMTP " + label + " timed out."'));
  assert.ok(gmail.includes('finally {\n    await smtp.close();'));
  assert.ok(gmail.includes('socket.close();'));
});
