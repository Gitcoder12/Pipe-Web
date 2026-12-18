/* Pure resource normalization and spatial aggregation.
 * Density is a count of observed records, never a proxy for capacity.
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
  const capacity = Number.isFinite(Number(record.capacity)) && record.capacity !== null
    ? Number(record.capacity) : null;

  return Object.freeze({
    id: String(record.id ?? ''),
    lat, lon, source, category,
    name: String(record.name || ''),
    observedAt,
    capacity,
    capacityUnit: capacity === null ? null : (record.capacityUnit || null),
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
        knownCapacity: 0, capacityRecordCount: 0, capacityUnits: new Set()
      });
    }
    const cell = cells.get(key);
    cell.count += 1;
    cell.categories[point.category] = (cell.categories[point.category] || 0) + 1;
    cell.sources.add(point.source);
    if (point.capacity !== null) {
      cell.knownCapacity += point.capacity;
      cell.capacityRecordCount += 1;
      if (point.capacityUnit) cell.capacityUnits.add(point.capacityUnit);
    }
  }
  return Array.from(cells.values()).map(cell => ({
    key: cell.key,
    count: cell.count,
    categories: cell.categories,
    sources: Array.from(cell.sources).sort(),
    knownCapacity: cell.capacityRecordCount ? cell.knownCapacity : null,
    capacityRecordCount: cell.capacityRecordCount,
    capacityUnits: Array.from(cell.capacityUnits).sort(),
    capacityComplete: cell.capacityRecordCount === cell.count
  })).sort((a, b) => a.key.localeCompare(b.key));
}

module.exports = { normalizeResource, aggregateGrid };
