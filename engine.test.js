import test from 'node:test';
import assert from 'node:assert/strict';
import './engine.js';
const E = globalThis.Engine;

test('every setting value changes the request', () => {
  const seen = new Set();
  for (const k of Object.keys(E.OPTIONS).filter(k => k !== 'effort'))
    for (const v of Object.keys(E.OPTIONS[k].opts)) {
      const a = E.build('optimize', { prompt: 'x', settings: { ...E.defaults(), [k]: v } }, 'id').user;
      if (v !== E.OPTIONS[k].def) { assert.ok(!seen.has(a), `${k}=${v} has no effect`); seen.add(a); }
      assert.ok(!a.includes('undefined'), `${k}=${v}`);
    }
});
test('each technique toggle changes the request', () => {
  const base = E.build('optimize', { prompt: 'x' }, 'id').user;
  for (const k of Object.keys(E.TECHNIQUES)) { const s = E.defaults(); s.on[k] = false; assert.notEqual(E.build('optimize', { prompt: 'x', settings: s }, 'id').user, base); }
});
test('unknown settings are discarded', () => {
  const s = E.clean({ model: 'evil', task: '__proto__', depth: 'constructor', on: { xml: 'no' } });
  assert.equal(s.model, 'opus'); assert.equal(s.task, 'auto'); assert.equal(s.depth, 'standard'); assert.equal(s.on.xml, true);
});
test('presets apply and do not leak', () => { assert.equal(E.preset('agent').on.role, false); assert.equal(E.preset('everyday').on.role, true); });
test('feedback and draft reach the request', () => {
  const u = E.build('optimize', { prompt: 'x', draft: 'DRAFT', feedback: 'FB' }, 'id').user; assert.match(u, /DRAFT/); assert.match(u, /FB/);
  assert.match(E.build('review', { prompt: 'x', draft: 'DRAFT' }, 'id').user, /First|first rewrite/);
});
test('parse reads a full reply', () => {
  const r = E.parse('===PROMPT===\n<a>\nHi\n</a>\n===CHANGES===\n- Clarity | Added x | Helps | more\n===QUESTIONS===\n1. Who?\nNone\n===NOTES===\n(empty)');
  assert.equal(r.prompt, '<a>\nHi\n</a>'); assert.deepEqual(r.changes, [{ name: 'Clarity', what: 'Added x', why: 'Helps | more' }]);
  assert.deepEqual(r.questions, ['Who?']); assert.deepEqual(r.notes, []); assert.ok(r.complete);
});
test('parse handles a partial stream and prompts quoting markers', () => {
  assert.equal(E.parse('===PROMPT===\nHello\n===CHAN').prompt, 'Hello'); assert.equal(E.parse('hi').prompt, '');
  assert.equal(E.parse('===PROMPT===\nA\n===CHANGES===\nB\n===CHANGES===\nx | y | z').prompt, 'A\n===CHANGES===\nB');
});
test('lint finds marks without overlaps', () => {
  const l = E.lint('You are a helpful assistant. You MUST think step by step!!! Try to write a good post');
  assert.ok(l.marks.length >= 5); for (let i = 1; i < l.marks.length; i++) assert.ok(l.marks[i].start >= l.marks[i - 1].end);
  assert.equal(E.lint('').marks.length + E.lint('').gaps.length, 0);
});
