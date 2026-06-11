import test from 'node:test';
import assert from 'node:assert/strict';
import { findList, normalizeItem, parseHeat, slug } from '../server.js';

test('findList supports common hot-list payload shapes', () => {
  assert.deepEqual(findList([{ title: 'a' }]), [{ title: 'a' }]);
  assert.deepEqual(findList({ data: { list: [{ title: 'b' }] } }), [{ title: 'b' }]);
  assert.deepEqual(findList({ newslist: [{ title: 'c' }] }), [{ title: 'c' }]);
});

test('parseHeat converts Chinese and compact heat labels', () => {
  assert.equal(parseHeat('2.5万', 0), 25000);
  assert.equal(parseHeat('1.2亿', 0), 120000000);
  assert.equal(parseHeat('8k', 0), 8000);
  assert.equal(parseHeat('', 3), 97);
});

test('normalizeItem maps heterogeneous fields to a trend item', () => {
  const item = normalizeItem({ word: 'AI 新模型', score: '3万', link: 'https://example.com' }, 0, {
    id: 'demo',
    name: 'Demo',
    category: '测试',
    homepage: 'https://example.com/home'
  });
  assert.equal(item.title, 'AI 新模型');
  assert.equal(item.heat, 30000);
  assert.equal(item.rank, 1);
  assert.equal(item.sourceName, 'Demo');
});

test('slug keeps unicode letters and removes separators', () => {
  assert.equal(slug('AI 新模型！！！'), 'ai-新模型');
});
