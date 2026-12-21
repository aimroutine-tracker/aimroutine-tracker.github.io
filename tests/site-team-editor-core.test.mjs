import test from 'node:test';
import assert from 'node:assert/strict';
import { editor } from '../social-team-editor.mjs';
import { positions } from '../social-team-kit.mjs';

test('New teams start private and only the final step can save', () => {
  const html = editor();
  assert.deepEqual([...html.matchAll(/data-editor-step="(\d+)"/g)].map(match => match[1]), ['0', '1', '2']);
  assert.equal(html.match(/type="submit"/g)?.length, 1);
  assert.match(html, /type="submit"[^>]*hidden/);
  assert.match(html, /name="public" type="checkbox"\s*>/);
  assert.match(html, /name="recruiting" type="checkbox" disabled/);
  assert.match(html, /name="color"[^>]*value="#ff596a"/);
  assert.match(html, /name="availability" maxlength="160"/);
  assert.deepEqual([...html.matchAll(/data-position="(\w+)"/g)].map(match => match[1]), positions);
});

test('Editing preserves recruitment categories and warns about closing applications', () => {
  const html = editor({ name: 'Nova', tag: 'NV', public: true, recruiting: true,
    settings: { color: '#b13055', positions: 'sub,coach,coach2', availability: 'Mar. & jeu.' } });
  assert.match(html, /name="recruiting" type="checkbox" checked/);
  assert.match(html, /data-close-warning/);
  assert.match(html, /name="positions" value="sub,coach"/);
  assert.match(html, /data-position="sub" aria-pressed="true"/);
  assert.match(html, /data-position="coach" aria-pressed="true"/);
  assert.doesNotMatch(html, /coach2/);
  assert.match(html, /name="color"[^>]*value="#b13055"/);
  assert.match(html, /value="Mar. &amp; jeu."/);
});

test('Profile text is escaped and only stored WebP images can load in the preview', () => {
  const html = editor({ name: '"><svg onload="bad()">', tag: 'NV', public: false, recruiting: true,
    logo: 'https://example.test/untrusted.png', banner: 'data:image/webp;base64,UklGR\" onerror="bad()',
    settings: { description: '</textarea><script>bad()</script>', color: '#ff596a" autofocus="' } });
  assert.match(html, /&lt;\/textarea&gt;&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|<svg onload|onerror=|autofocus=|example\.test/);
  assert.match(html, /name="recruiting" type="checkbox" disabled/);
});
