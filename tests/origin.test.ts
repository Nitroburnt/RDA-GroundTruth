import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAllowedOrigin, trustedOrigins } from '../src/lib/origin';

test('trustedOrigins expands localhost to include *.localhost with same scheme and port', () => {
  const prev = process.env.BETTER_AUTH_URL;
  try {
    process.env.BETTER_AUTH_URL = 'http://localhost:3000';
    assert.deepEqual(trustedOrigins(), ['http://localhost:3000', 'http://*.localhost:3000']);

    process.env.BETTER_AUTH_URL = 'http://127.0.0.1:3212';
    assert.deepEqual(trustedOrigins(), ['http://127.0.0.1:3212']);
  } finally {
    if (prev === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = prev;
  }
});

test('isAllowedOrigin permits *.localhost on matching port and rejects untrusted origins', () => {
  const prev = process.env.BETTER_AUTH_URL;
  try {
    process.env.BETTER_AUTH_URL = 'http://localhost:3000';
    assert.equal(isAllowedOrigin('http://localhost:3000', 'http://localhost:3000/api/workflow/x'), true);
    assert.equal(isAllowedOrigin('http://partnerships.localhost:3000', 'http://partnerships.localhost:3000/api/workflow/x'), true);
    assert.equal(isAllowedOrigin('http://operations.localhost:3000', 'http://operations.localhost:3000/api/workflow/x'), true);
    assert.equal(isAllowedOrigin('http://donor.localhost:9999', 'http://localhost:3000/api/workflow/x'), false);
    assert.equal(isAllowedOrigin('https://donor.localhost:3000', 'http://localhost:3000/api/workflow/x'), false);
    assert.equal(isAllowedOrigin('https://example.invalid', 'http://localhost:3000/api/workflow/x'), false);
    assert.equal(isAllowedOrigin(null, 'http://localhost:3000/api/workflow/x'), false);
  } finally {
    if (prev === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = prev;
  }
});
