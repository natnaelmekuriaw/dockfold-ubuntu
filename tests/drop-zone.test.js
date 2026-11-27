import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isGroupDropCenter } from '../dist/drop-zone.js';

test('vertical docks reserve the leading and trailing edges for reordering', () => {
    assert.equal(isGroupDropCenter(24, 32, 48, 64, false), true);
    assert.equal(isGroupDropCenter(24, 8, 48, 64, false), false);
    assert.equal(isGroupDropCenter(24, 56, 48, 64, false), false);
});

test('horizontal docks reserve the left and right edges for reordering', () => {
    assert.equal(isGroupDropCenter(32, 24, 64, 48, true), true);
    assert.equal(isGroupDropCenter(8, 24, 64, 48, true), false);
    assert.equal(isGroupDropCenter(56, 24, 64, 48, true), false);
});
