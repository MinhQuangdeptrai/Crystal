'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { localPreviewUrl } = require(require('node:path').join(process.env.CRYSTAL_TEST_EXTENSION || require('node:path').resolve(__dirname,'../extensions/crystal-foundation'), 'browser.cjs'));

test('open local preview accepts only explicit loopback HTTP and HTTPS addresses', () => {
  assert.equal(localPreviewUrl('localhost:3000/ready?a=1'), 'http://localhost:3000/ready?a=1');
  assert.equal(localPreviewUrl('https://[::1]:4000/'), 'https://[::1]:4000/');
  assert.equal(localPreviewUrl('http://127.0.0.1:43121/'), 'http://127.0.0.1:43121/');
  for (const value of [
    '', 'file:///D:/private', 'javascript:alert(1)', 'https://localhost.example.test',
    '127.1:3000', 'https://127.0.0.1@other.test', 'http://user:pass@localhost',
    'http://0127.0.0.1', 'http://0177.0.0.1', 'http://localhost\\@example.test',
    'https://localhost:65536', '//localhost:8080', 'http://localhost/a b',
  ]) assert.equal(localPreviewUrl(value), undefined, value);
});
