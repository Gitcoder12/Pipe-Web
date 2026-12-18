'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeResource, aggregateGrid } = require('../src/resources/resource-intelligence');

test('normalizes coordinates and preserves source provenance', () => {
  const point = normalizeResource({
    id: 'p1', latitude: 17.4, longitude: 78.4,
    source: 'Open Data Portal', category: 'Water'
  });
  assert.equal(point.lat, 17.4);
  assert.equal(point.category, 'water');
  assert.equal(point.source, 'Open Data Portal');
  assert.equal(point.capacity, null);
});

test('rejects missing provenance and invalid coordinates or capacity', () => {
  assert.throws(() => normalizeResource({ lat: 1, lon: 2 }), /provenance/);
  assert.throws(() => normalizeResource({ lat: 91, lon: 2, source: 'x' }), /latitude/);
  assert.throws(() => normalizeResource({ lat: 1, lon: 2, source: 'x', capacity: -1 }), /capacity/);
});

test('separates point density from incomplete capacity observations', () => {
  const cells = aggregateGrid([
    { lat: 17.4, lon: 78.4, source: 'A', category: 'power', capacity: 50, capacityUnit: 'MW' },
    { lat: 17.5, lon: 78.5, source: 'B', category: 'water' }
  ], 1);
  assert.equal(cells.length, 1);
  assert.equal(cells[0].count, 2);
  assert.equal(cells[0].knownCapacity, 50);
  assert.equal(cells[0].capacityRecordCount, 1);
  assert.equal(cells[0].capacityComplete, false);
  assert.deepEqual(cells[0].sources, ['A', 'B']);
});

test('does not sum incompatible capacity units', () => {
  const [cell] = aggregateGrid([
    { lat: 0, lon: 0, source: 'A', capacity: 2, capacityUnit: 'MW' },
    { lat: 0.1, lon: 0.1, source: 'B', capacity: 3, capacityUnit: 'GW' }
  ], 1);
  assert.equal(cell.knownCapacity, null);
  assert.deepEqual(cell.capacityByUnit, { GW: 3, MW: 2 });
});

test('rejects invalid grid sizes', () => {
  assert.throws(() => aggregateGrid([], 0), /cellSize/);
});
