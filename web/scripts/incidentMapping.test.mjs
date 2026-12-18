import test from 'node:test';
import assert from 'node:assert/strict';
import { mapDatabaseToSOSSignal as map, incidentExportRow } from '../src/services/incidentMapping.ts';

const row = { sosId: 'test-1', peopleCount: 24, message: 'ସାହାଯ୍ୟ', userName: 'ଆଶା', userPhone: '01234', source: 'android_app' };
test('Android group SOS retains original text and profile without GPS', () => {
  const incident = map(row);
  assert.equal(incident.id, row.sosId);
  assert.equal(incident.peopleCount, 24);
  assert.equal(incident.userName, row.userName);
  assert.equal(incident.userPhone, row.userPhone);
  assert.equal(incident.rawText, row.message);
  assert.equal(incident.hasValidGps, false);
  assert.equal(Number.isFinite(incident.lat), false);
  assert.equal(incident.accuracyM, undefined);
});
test('invalid locations are excluded from mapping', () => {
  for (const [latitude, longitude] of [[null, 80], ['', 80], [0,0], [91,80], [12,190]]) {
    assert.equal(map({...row, latitude, longitude}).hasValidGps, false);
  }
});
test('valid GPS and millisecond timestamp survive refresh', () => {
  const incident = map({...row, latitude:20.1, longitude:85.2, locationTimestamp:'1720000000000', locationAccuracy:9});
  assert.ok(incident.hasValidGps);
  assert.equal(incident.accuracyM,9);
  assert.equal(Date.parse(incident.locationTimestamp),1720000000000);
});
test('operator actions map to incident state', () => {
  for (const [deliveryState, status] of Object.entries({ACKNOWLEDGED:'Urgent',DISPATCHED:'Dispatched',CLOSED:'Resolved'})) {
    assert.equal(map({...row, deliveryState}).status, status);
  }
});

test('audit export uses source fields, escapes CSV and preserves missing location', () => {
  const incident = map({...row, ttl: 19, protocolVersion:'1.0', deliveryState:'DISPATCHED', district:'=TEST("east")'});
  const csv = incidentExportRow(incident);
  assert.ok(csv.includes('""east""'));
  assert.ok(csv.includes("'=TEST"));
  assert.ok(csv.includes('"DISPATCHED"'));
  assert.ok(csv.includes('"19"'));
  assert.ok(!csv.includes('NaN') && !csv.includes('4.2m'));
});
