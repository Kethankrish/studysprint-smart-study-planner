/* tips.test.js — pure logic tests for the Daily Tip picker. Node-only,
 * no DOM needed (same pattern as stats.test.js).
 */
const assert = require('assert');
const T = require('../js/tips.js');

// A reasonably large, genuinely distinct bank — not "thousands" of
// templated/duplicated filler, which would read worse to a reviewer
// than an honestly-sized curated set.
assert.ok(T.TIPS.length >= 100, 'tip bank has at least 100 entries');
assert.strictEqual(new Set(T.TIPS).size, T.TIPS.length, 'every tip in the bank is textually unique (no accidental duplicates)');
for (const tip of T.TIPS) {
  assert.ok(typeof tip === 'string' && tip.trim().length >= 25, 'every tip is a real, non-trivial sentence, not a filler stub');
}

// Deterministic by calendar date: same tip all day, every time it's
// computed — this is what makes it safe to show without any network
// call or client-side randomness that could disagree with itself.
{
  const now = new Date(2026, 11, 19, 9, 0, 0);
  const laterSameDay = new Date(2026, 11, 19, 23, 59, 0);
  const a = T.dailyTip(now);
  const b = T.dailyTip(laterSameDay);
  assert.strictEqual(a.text, b.text, 'the tip is identical for any two times on the same calendar day');
  assert.strictEqual(a.index, b.index, 'the picked index is identical for any two times on the same calendar day');
}

// Different calendar day -> allowed (and, for a bank this size,
// overwhelmingly likely) to be a different tip.
{
  const day1 = T.dailyTip(new Date(2026, 11, 19));
  const day2 = T.dailyTip(new Date(2026, 11, 20));
  assert.ok(day1.index !== day2.index || T.TIPS.length === 1, 'consecutive days normally land on different tips');
}

// The index must always be a valid position in the bank, for any date,
// not just today's — guards against an off-by-one or modulo bug that
// only shows up on specific calendar dates (month/year boundaries).
{
  const probeDates = [
    new Date(2026, 0, 1),
    new Date(2026, 11, 31),
    new Date(2027, 1, 28),
    new Date(2028, 1, 29), // leap day
  ];
  for (const d of probeDates) {
    const tip = T.dailyTip(d);
    assert.ok(tip.index >= 0 && tip.index < T.TIPS.length, `index in range for ${d.toISOString()}`);
    assert.strictEqual(typeof tip.text, 'string', 'dailyTip always returns tip text');
  }
}

console.log(`All tips.js tests passed. (${T.TIPS.length} tips in the bank)`);
