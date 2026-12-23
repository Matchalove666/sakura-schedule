/* schools.test.js — 学校目录查询单测：node tests/schools.test.js */
const assert = require('node:assert/strict');
const Schools = require('../assets/js/schools.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

t('目录非空且有去重 id', () => {
  assert.ok(Schools.count() >= 30);
  const ids = Schools.all().map(s => s.id);
  assert.equal(new Set(ids).size, ids.length, 'id 应唯一');
});

t('省份列表', () => {
  const ps = Schools.provinces();
  assert.ok(ps.includes('广东'));
  assert.ok(ps.includes('北京'));
  assert.equal(new Set(ps).size, ps.length);
});

t('按全称搜索', () => {
  assert.equal(Schools.search('暨南大学').length, 1);
  assert.equal(Schools.search('暨南大学')[0].id, 'jnu');
});

t('按拼音首字母搜索', () => {
  const r = Schools.search('jndx');
  assert.ok(r.some(s => s.id === 'jnu'));
});

t('按省份筛选', () => {
  const gd = Schools.search('', '广东');
  assert.ok(gd.length >= 3);
  assert.ok(gd.every(s => s.province === '广东'));
});

t('按协议搜索', () => {
  const qz = Schools.search('强智');
  assert.ok(qz.every(s => s.edu && s.edu.protocol === 'qz'));
  const hall = Schools.search('servicehall');
  assert.ok(hall.some(s => s.id === 'jnu'));
});

t('教务信息完整性', () => {
  const jnu = Schools.byId('jnu');
  assert.equal(jnu.edu.protocol, 'servicehall');
  assert.equal(jnu.edu.url, 'https://jw.jnu.edu.cn');
  assert.ok(/^https?:\/\//.test(jnu.website));
  // 扩充后的直连教务学校规模（>= 400 所）且支持热门直连列表
  assert.ok(Schools.hot().length >= 400, '直连教务学校应 >= 400，实际 ' + Schools.hot().length);
  const pku = Schools.byId('pku');
  assert.ok(pku && pku.edu && /^https?:\/\//.test(pku.edu.url));
  assert.ok(/^https?:\/\//.test(pku.website));
});

t('所有含教务地址的学校 URL 合法', () => {
  Schools.all().forEach(s => {
    if (s.edu && s.edu.url) assert.ok(/^https?:\/\//.test(s.edu.url), s.name + ' 地址非法');
    if (s.website) assert.ok(/^https?:\/\//.test(s.website), s.name + ' 官网非法');
  });
});

t('协议显示名', () => {
  assert.equal(Schools.protocolName('qz'), '强智教务');
  assert.equal(Schools.protocolName('zf_new'), '新正方教务');
  assert.equal(Schools.protocolName('servicehall'), '服务大厅 / CAS');
});

t('applyRemoteRules 支持云端规则热更新（合并覆盖与新增学校）', () => {
  const before = Schools.count();
  const n = Schools.applyRemoteRules([
    { id: 'test-hot-school', name: '测试热更新大学', province: '北京', city: '北京', py: 'csrgxdx', edu: { protocol: 'qz', url: 'https://jw.test.edu.cn' } }
  ]);
  assert.equal(n, 1);
  assert.equal(Schools.count(), before + 1);
  assert.equal(Schools.byId('test-hot-school').edu.url, 'https://jw.test.edu.cn');
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
