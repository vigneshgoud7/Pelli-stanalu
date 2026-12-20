import test from 'node:test'
import assert from 'node:assert/strict'
import { compareRsvps, scenarioDraft } from './rsvp.ts'

const family = (name, size = 4, extra = {}) => ({
  name, size, elders: 0, wheelchairs: 0, sit_with: [], keep_apart: [], ...extra,
})
const floor = {
  tables: [
    { id: 'T1', row: 0, col: 0, seats: 10, wheelchair_spots: 2 },
    { id: 'T2', row: 0, col: 3, seats: 10, wheelchair_spots: 0 },
  ],
  doors: [], heaters: [{ row: 1, col: 0 }],
}

test('compares additions, cancellations, edits and preserves valid pins', () => {
  const current = [family('A', 4, { pinned_table: 'T1' }), family('B')]
  const incoming = [family('A', 5), family('C', 2)]
  const result = compareRsvps(current, incoming, floor)
  assert.deepEqual(result.changes.map((c) => [c.name, c.kind]), [
    ['A', 'changed'], ['C', 'added'], ['B', 'cancelled'],
  ])
  assert.deepEqual(result.changes.map((c) => c.delta), [1, 2, -4])
  assert.equal(result.families[0].pinned_table, 'T1')
  assert.equal(current[0].size, 4)
})

test('scenarios leave the original inputs intact and clean removed references', () => {
  const families = [family('A', 4, { pinned_table: 'T1' }), family('B', 3, { sit_with: ['A'] })]
  const cancelled = scenarioDraft(families, floor, 'cancellation', 'A', 0, '')
  assert.deepEqual(cancelled.families[0].sit_with, [])
  const closed = scenarioDraft(families, floor, 'table', 'T1', 0, '')
  assert.equal(closed.floor.tables.length, 1)
  assert.equal(closed.families[0].pinned_table, undefined)
  assert.equal(families[0].pinned_table, 'T1')
  assert.equal(floor.tables.length, 2)
  assert.equal(scenarioDraft(families, floor, 'heater', '0', 0, '').floor.heaters.length, 0)
})

test('invalid scenarios are rejected', () => {
  assert.throws(() => scenarioDraft([family('A')], floor, 'arrival', '', 2, 'a'))
  assert.throws(() => scenarioDraft([family('A', 4, { elders: 2 })], floor, 'resize', 'A', 1, ''))
  assert.throws(() => scenarioDraft([family('A')], floor, 'cancellation', 'A', 1, ''))
})
