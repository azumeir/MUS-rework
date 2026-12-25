const test = require('node:test');
const assert = require('node:assert/strict');

const { isStrongPassword } = require('../src/utils/password');

test('accepts any symbol in a strong password', () => {
  for (const password of ['Campus2026#', 'Campus2026-x', 'Campus 2026_']) {
    assert.equal(isStrongPassword(password), true, password);
  }
});

test('rejects passwords that miss part of the rule', () => {
  for (const password of [undefined, 12345678, 'Ab1!', 'campus2026!', 'CAMPUS2026!', 'Campusabc!', 'Campus2026', 'Campus 2026']) {
    assert.equal(isStrongPassword(password), false, String(password));
  }
});
