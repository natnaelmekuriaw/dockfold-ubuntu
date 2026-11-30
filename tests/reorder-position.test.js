import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nativeGapCoordinate, visibleGapIndex } from '../dist/reorder-position.js';

test('a gap next to a collapsed group maps to its original favorite boundary', () => {
    const slots = [{ index: 0, center: 25 }, { index: 2, center: 75 }, { index: 5, center: 125 }];
    assert.equal(visibleGapIndex(50, slots, 6, false), 2);
    assert.equal(visibleGapIndex(100, slots, 6, false), 5);
});
