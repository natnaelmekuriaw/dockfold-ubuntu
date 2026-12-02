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

test('the exact center-zone boundaries stay with the native dock', () => {
    assert.equal(isGroupDropCenter(10, 20, 30, 100, false), false);
    assert.equal(isGroupDropCenter(10, 80, 30, 100, false), false);
    assert.equal(isGroupDropCenter(10, 21, 30, 100, false), true);
    assert.equal(isGroupDropCenter(10, 79, 30, 100, false), true);
});

test('points outside an icon or invalid allocations cannot group', () => {
    for (const input of [[-1, 30, 30, 60], [30, 30, 30, 60], [5, -1, 30, 60],
        [5, 60, 30, 60], [0, 0, 0, 0], [4, 20, -1, 40], [NaN, 20, 30, 60],
        [5, Infinity, 30, 60], [5, 20, Infinity, 60]])
        assert.equal(isGroupDropCenter(...input, false), false);
});
