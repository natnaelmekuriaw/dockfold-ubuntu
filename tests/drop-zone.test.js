import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isGroupDropCenter } from '../dist/drop-zone.js';

test('vertical docks reserve the leading and trailing edges for reordering', () => {
    assert.equal(isGroupDropCenter(24, 32, 48, 64, false), true);
    assert.equal(isGroupDropCenter(24, 8, 48, 64, false), false);
    assert.equal(isGroupDropCenter(24, 56, 48, 64, false), false);
});
