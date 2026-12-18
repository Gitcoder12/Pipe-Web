/* Provenance-aware resource normalization and spatial aggregation.
 * Density counts observations; it never implies physical capacity.
 */
'use strict';

function normalizeResource(record) {
  if (!record || typeof record !== 'object') throw new TypeError('record must be an object');
  const lat = Number(record.lat ?? record.latitude);
  const lon = Number(record.lon ?? record.lng ?? record.longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new RangeError('invalid latitude');
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) throw new RangeError('invalid longitude');

  const source = String(record.source || '').trim();
  const category = String(record.category || 'unknown').trim().toLowerCase();
  if (!source) throw new TypeError('source provenance is required');

  const observedAt = record.observedAt || record.timestamp || null;
  const rawCapacity = record.capacity;
  const capacity = rawCapacity !== null && rawCapacity !== undefined && rawCapacity !== ''
    ? Number(rawCapacity) : null;
  if (capacity !== null && (!Number.isFinite(capacity) || capacity < 0)) {
    throw new RangeError('capacity must be a finite non-negative number');
  }
  const capacityUnit = capacity === null ? null : String(record.capacityUnit || 'unspecified').trim();

  return Object.freeze({
    id: String(record.id ?? ''),
    lat, lon, source, category, name: String(record.name || ''),
    observedAt, capacity, capacityUnit,
    properties: record.properties && typeof record.properties === 'object'
      ? { ...record.properties } : {}
  });
}

function aggregateGrid(records, cellSize = 1) {
  if (!Number.isFinite(cellSize) || cellSize <= 0 || cellSize > 30) {
    throw new RangeError('cellSize must be in (0, 30]');
  }
  const cells = new Map();
  for (const input of records || []) {
    const point = normalizeResource(input);
    const x = Math.floor((point.lon + 180) / cellSize);
    const y = Math.floor((point.lat + 90) / cellSize);
    const key = x + ':' + y;
    if (!cells.has(key)) {
      cells.set(key, {
        key, count: 0, categories: {}, sources: new Set(),
        capacityByUnit: {}, capacityRecordCount: 0, capacityUnits: new Set()
      });
    }
    const cell = cells.get(key);
    cell.count += 1;
    cell.categories[point.category] = (cell.categories[point.category] || 0) + 1;
    cell.sources.add(point.source);
    if (point.capacity !== null) {
      const unit = point.capacityUnit || 'unspecified';
      cell.capacityByUnit[unit] = (cell.capacityByUnit[unit] || 0) + point.capacity;
      cell.capacityRecordCount += 1;
      cell.capacityUnits.add(unit);
    }
  }
  return Array.from(cells.values()).map(cell => {
    const units = Array.from(cell.capacityUnits).sort();
    return {
      key: cell.key,
      count: cell.count,
      categories: cell.categories,
      sources: Array.from(cell.sources).sort(),
      // A scalar is safe only when every reported capacity uses one unit.
      knownCapacity: units.length === 1 ? cell.capacityByUnit[units[0]] : null,
      capacityByUnit: cell.capacityByUnit,
      capacityRecordCount: cell.capacityRecordCount,
      capacityUnits: units,
      capacityComplete: cell.capacityRecordCount === cell.count
    };
  }).sort((a, b) => a.key.localeCompare(b.key));
}

module.exports = { normalizeResource, aggregateGrid };
