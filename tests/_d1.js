/* 测试用：用 Node 内置 SQLite 模拟 Cloudflare D1，让 Worker 能原样跑起来 */
'use strict';

const fs = require('fs');
let DatabaseSync = null;
try { DatabaseSync = require('node:sqlite').DatabaseSync; } catch (e) { /* Node < 22.5 */ }

function makeD1(schemaFile) {
  if (!DatabaseSync) throw new Error('当前 Node 不支持 node:sqlite');
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(schemaFile, 'utf8'));

  function wrap(sql, args) {
    const stmt = () => db.prepare(sql);
    return {
      first: async () => stmt().all(...args)[0] || null,
      all: async () => ({ results: stmt().all(...args) }),
      run: async () => {
        const info = stmt().run(...args);
        return { success: true, meta: { changes: info.changes } };
      }
    };
  }

  return {
    prepare(sql) {
      const t = wrap(sql, []);
      t.bind = (...args) => wrap(sql, args);
      return t;
    },
    batch: async (stmts) => Promise.all(stmts.map(s => s.run()))
  };
}

module.exports = { makeD1, hasSqlite: !!DatabaseSync };
