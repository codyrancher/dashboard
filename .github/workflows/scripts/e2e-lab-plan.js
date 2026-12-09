#!/usr/bin/env node

/**
 * Plans the e2e-lab replay jobs from `.github/e2e-lab.json`, printing GitHub outputs `matrix` and `mocks-run`.
 *
 * - `runs`: explicit jobs, `{ username, tag, features, specs, repeat }`
 * - `suite`: how many times to replay every CI integration group, sharded as CI shards them (0 or absent: none)
 * - `groups`: limits `suite` to these groups, e.g. `["admin@explorer2"]`
 * - `replayLog`: log every replayed request
 * - `videos`: record a video of each spec
 * - `mocksRun`: a fork run whose `e2e-mocks-*` artifacts replace the committed bundles
 */

const { execFileSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const GROUPS = {
  roles:    [{ username: 'admin', tag: '@adminUser' }, { username: 'standard_user', tag: '@standardUser' }],
  features: [
    ['@navigation', '@extensions'], ['@charts'], ['@explorer'], ['@explorer2'], ['@virtualizationMgmt', '@fleet'],
    ['@generic', '@globalSettings'], ['@manager'], ['@userMenu', '@usersAndAuths'], ['@components']
  ]
};

const lab = require(path.join(ROOT, '.github', 'e2e-lab.json'));
const replayLog = (r) => !!(r.replayLog ?? lab.replayLog);
const videos = (r) => !!(r.videos ?? lab.videos);
const include = [];

(lab.runs || []).forEach((r, i) => {
  for (let n = 1; n <= (r.repeat || 1); n++) {
    include.push({
      id: `${ i + 1 }.${ n }`, username: r.username, tag: r.tag, features: r.features, specs: [].concat(r.specs).join(','), replayLog: replayLog(r), videos: videos(r)
    });
  }
});

if (lab.suite) {
  const out = execFileSync('node', [path.join(__dirname, 'e2e-plan.js'), 'integration'], {
    cwd: ROOT, env: { ...process.env, E2E_GROUPS: JSON.stringify(GROUPS) }, encoding: 'utf8'
  });
  const planned = JSON.parse(out.split('\n').find((l) => l.startsWith('matrix=')).substring('matrix='.length)).include;
  const wanted = (lab.groups || []).length ? new Set(lab.groups) : undefined;

  for (let n = 1; n <= lab.suite; n++) {
    planned.forEach((p) => {
      const group = `${ p.username }${ p.features.join('') }`;

      if (wanted && !wanted.has(group)) {
        return;
      }
      include.push({
        id: `${ group }-${ p.shard }of${ p.shards }.${ n }`, username: p.username, tag: p.tag, features: p.features, specs: p.specs, replayLog: replayLog(lab), videos: videos(lab)
      });
    });
  }
}

console.log(`matrix=${ JSON.stringify({ include }) }`);
console.log(`mocks-run=${ lab.mocksRun || '' }`);
