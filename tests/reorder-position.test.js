import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nativeGapCoordinate, visibleGapIndex } from '../dist/reorder-position.js';

test('a gap next to a collapsed group maps to its original favorite boundary', () => {
    const slots = [{ index: 0, center: 25 }, { index: 2, center: 75 }, { index: 5, center: 125 }];
    assert.equal(visibleGapIndex(50, slots, 6, false), 2);
    assert.equal(visibleGapIndex(100, slots, 6, false), 5);
});

test('the gaps before the first and after the last visible slot retain the outer bounds', () => {
    const slots = [{ index: 0, center: 25 }, { index: 2, center: 75 }];
    assert.equal(visibleGapIndex(10, slots, 4, false), 0);
    assert.equal(visibleGapIndex(110, slots, 4, false), 4);
});

test('right-to-left gaps use the same favorite indices in descending screen order', () => {
    const slots = [{ index: 0, center: 125 }, { index: 2, center: 75 }, { index: 5, center: 25 }];
    assert.equal(visibleGapIndex(140, slots, 6, true), 0);
    assert.equal(visibleGapIndex(100, slots, 6, true), 2);
    assert.equal(visibleGapIndex(45, slots, 6, true), 5);
    assert.equal(visibleGapIndex(10, slots, 6, true), 6);
});

test('the synthetic coordinate round-trips through the native slot calculation', () => {
    for (const rtl of [false, true]) {
        const childCount = 8;
        const extent = 287.5;
        for (let index = 0; index <= 6; index++) {
            const coordinate = nativeGapCoordinate(index, childCount, extent, rtl);
            const bucket = Math.floor(coordinate * childCount / extent);
            assert.equal(rtl ? childCount - bucket : bucket, index);
        }
    }
});

test('unallocated or inconsistent native geometry stays with the stock handler', () => {
    for (const input of [[-1, 8, 400], [9, 8, 400], [1.5, 8, 400], [0, 0, 400],
        [1, 8, 0], [1, 8, Infinity]])
        assert.equal(nativeGapCoordinate(...input, false), null);
});
