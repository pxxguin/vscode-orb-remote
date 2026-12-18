// Smoke test: runs the real orb.ts / remote.ts logic against the local OrbStack,
// with a minimal stub of the `vscode` module. Requires OrbStack with >=1 machine.
const path = require('path');
const Module = require('module');
const assert = require('assert');
const esbuild = require('esbuild');

const outdir = path.join(__dirname, '.out');
esbuild.buildSync({
  entryPoints: ['orb', 'remote', 'folders', 'docker'].map((f) => path.join(__dirname, `../src/${f}.ts`)),
  outdir, bundle: false, platform: 'node', format: 'cjs', logLevel: 'error',
});

const origLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'vscode') {
    return {
      workspace: { getConfiguration: () => ({ get: () => '' }), workspaceFolders: [] },
      Uri: { from: (c) => ({ toString: () => `${c.scheme}://${c.authority}${c.path}` }) },
    };
  }
  return origLoad.call(this, req, ...rest);
};
const orb = require(path.join(outdir, 'orb'));
const remote = require(path.join(outdir, 'remote'));
const docker = require(path.join(outdir, 'docker'));

(async () => {
  assert.ok(orb.isInstalled(), 'orbctl not found');
  assert.ok(await orb.isRunning(), 'OrbStack not running');
  const ms = await orb.listMachines();
  console.log('machines:', ms.map((m) => `${m.name}(${m.state}, ${m.prettyName})`).join(', '));
  assert.ok(ms.length > 0, 'no machines');
  const m = ms.find((x) => x.state === 'running') ?? ms[0];
  assert.strictEqual(remote.remoteAuthority(m.name), `ssh-remote+${m.name}@orb`);
  assert.strictEqual(
    remote.remoteFolderUri(m.name, '/tmp').toString(),
    `vscode-remote://ssh-remote+${m.name}@orb/tmp`,
  );
  const home = await orb.machineHome(m.name);
  assert.ok(home.startsWith('/'), `bad home: ${home}`);
  const target = orb.machineTarget(m.name);
  const root = await target.listDirs('/');
  assert.ok(root.includes('home') && root.includes('Users'), `unexpected / listing: ${root}`);
  await assert.rejects(target.listDirs('/no/such/dir'), /Can't open/);
  const sugg = await target.suggestions(home);
  assert.strictEqual(sugg[0].path, home);
  console.log(`ok: ${m.name} -> ${remote.remoteAuthority(m.name)}, home ${home}, / has ${root.length} dirs`);

  // Docker: only checks parsing; passes with zero containers.
  const cs = await docker.listContainers();
  for (const c of cs) {
    assert.ok(c.name && c.image && c.state, `bad container: ${JSON.stringify(c)}`);
  }
  const running = cs.find((c) => c.state === 'running');
  if (running) {
    const t = docker.containerTarget(running);
    const home = await t.home();
    const sugg = await t.suggestions(home);
    assert.ok(sugg.some((x) => x.path === '/'), 'container root not suggested');
    assert.ok(Array.isArray(await t.listDirs('/')), 'listDirs failed');
    console.log(`ok: ${running.name} -> ${remote.containerAuthority(running.name)} home ${home}; suggestions: ${sugg.map((x) => `${x.path} (${x.description})`).join(', ')}`);
  }
  console.log('containers:', cs.map((c) => `${c.name}[${c.state}${c.project ? ` ${c.project}/${c.service}` : ''}]`).join(', ') || '(none)');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
