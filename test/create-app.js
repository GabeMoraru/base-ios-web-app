// `npm run create-app` turns a copy of the base into a new app that still builds: run on a copy of this repo (its
// current files, committed or not), it rewrites the identity (app.config.ts, theme.css, package.json, README.md,
// PRODUCT.md, CLAUDE.md), removes the starter and the base-only tooling, and the result typechecks, builds and passes
// its own Node checks (docs, CI groups, model) and the browser tests that name scenes (mobile, stage). Then
// `npm run sync-base` from this repo into the new app plans nothing app-owned, never brings the base-only tooling back,
// and records the base commit. Run: node test/create-app.js
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {APP_OWNED_PATHS, BASE_VERSION_FILE} from '../scripts/sync-base.js';
import {BASE_ONLY_FILES, STARTER_FILES} from '../scripts/create-app.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const appRoot = mkdtempSync(join(tmpdir(), 'create-app-'));
const run = (command, args, cwd = appRoot) => execFileSync(command, args, {cwd, encoding: 'utf8', stdio: 'pipe'});
try {
  // the repo as it stands, as "Use this template" would copy it
  const files = run('git', ['ls-files', '-co', '--exclude-standard'], root).split('\n').filter(Boolean);
  for (const file of files) {
    if (!existsSync(join(root, file))) continue;
    mkdirSync(dirname(join(appRoot, file)), {recursive: true});
    // a symlink (AGENTS.md) stays one, as GitHub copies it
    if (lstatSync(join(root, file)).isSymbolicLink()) symlinkSync(readlinkSync(join(root, file)), join(appRoot, file));
    else cpSync(join(root, file), join(appRoot, file));
  }
  symlinkSync(join(root, 'node_modules'), join(appRoot, 'node_modules'), 'dir');
  if (!existsSync(join(appRoot, 'README.md'))) writeFileSync(join(appRoot, 'README.md'), '# Base\n');
  run('git', ['init', '--quiet']);

  // bad input stops before any change
  assert.throws(
    () =>
      run('node', [
        'scripts/create-app.js',
        '--name',
        'X',
        '--short-name',
        'Far too long a name',
        '--slug',
        'x',
        '--description',
        'y',
      ]),
    /over 12 characters/,
  );
  assert.throws(
    () =>
      run('node', [
        'scripts/create-app.js',
        '--name',
        'X',
        '--short-name',
        'X',
        '--slug',
        'Bad Slug',
        '--description',
        'y',
      ]),
    /--slug/,
  );
  assert.match(readFileSync(join(appRoot, 'app.config.ts'), 'utf8'), /slug: 'base-ios-web-app'/, 'nothing changed');

  run('node', [
    'scripts/create-app.js',
    '--name',
    "Pocket Synth's",
    '--short-name',
    'Synth',
    '--slug',
    'pocket-synth',
    '--description',
    'A synth in your pocket.',
    '--background',
    '#101018',
    '--accent',
    '#ff8a65',
    '--skip-assets',
  ]);
  const config = (await import(join(appRoot, 'app.config.ts') + '?created')).default;
  assert.equal(config.name, "Pocket Synth's");
  assert.equal(config.shortName, 'Synth');
  assert.equal(config.slug, 'pocket-synth');
  assert.equal(config.description, 'A synth in your pocket.');
  assert.equal(config.backgroundColor, '#101018');
  assert.equal(config.accentColor, '#ff8a65');
  const theme = readFileSync(join(appRoot, 'src/styles/theme.css'), 'utf8');
  assert.match(theme, /--color-background: #101018;/);
  assert.match(theme, /--color-accent: #ff8a65;/);
  const packageJson = JSON.parse(readFileSync(join(appRoot, 'package.json'), 'utf8'));
  assert.equal(packageJson.name, 'pocket-synth');
  assert.match(readFileSync(join(appRoot, 'README.md'), 'utf8'), /^# Pocket Synth's\n/);
  assert.match(readFileSync(join(appRoot, 'PRODUCT.md'), 'utf8'), /^# Pocket Synth's\n\nA synth in your pocket\./);
  for (const file of [...STARTER_FILES, ...BASE_ONLY_FILES])
    assert.ok(!existsSync(join(appRoot, file)), `${file} removed`);
  assert.equal(packageJson.scripts['create-app'], undefined, 'no create-app script');
  const agentNotes = readFileSync(join(appRoot, 'CLAUDE.md'), 'utf8');
  assert.match(agentNotes, /^## This app$/m);
  assert.doesNotMatch(agentNotes, /the starter|Starting a new app/);
  console.log('Passed create-app rewrites the identity and removes the starter');

  // the new app compiles (svelte-check, then the production build) and its model test runs
  run('npx', ['svelte-check', '--tsconfig', './tsconfig.json', '--fail-on-warnings', '--output', 'machine']);
  run('npx', ['vite', 'build', '--logLevel', 'error', '--outDir', join(appRoot, 'dist')]);
  assert.match(readFileSync(join(appRoot, 'dist/manifest.webmanifest'), 'utf8'), /"short_name": "Synth"/);
  for (const check of ['test/model.js', 'test/docs.js', 'test/conventions.js']) run('node', [check]);
  run('node', ['test/support/groups.js', 'quick']);
  console.log('Passed the new app typechecks, builds and passes its Node checks');

  // the browser tests that name a scene: the starter's are gone, and a new app must pass CI from its first commit
  const testEnvironment = {...process.env};
  // each builds the new app, not the base's build this run shares
  delete testEnvironment.APP_TEST_URL;
  // one after the other: each draws 3D in software
  for (const check of ['test/mobile.js', 'test/stage.js'])
    execFileSync('node', [check], {cwd: appRoot, env: testEnvironment, encoding: 'utf8', stdio: 'pipe'});
  console.log('Passed the new app fits every iPhone and runs its scene');

  // a sync from the base touches only base-owned files
  const planned = run('node', ['scripts/sync-base.js', '--from', root, '--dry-run'])
    .split('\n')
    .map((line) => line.match(/^ {2}(?:add|update|remove) +(\S+)$/)?.[1])
    .filter(Boolean);
  const appOwned = planned.filter((file) =>
    APP_OWNED_PATHS.some((owned) => (owned.endsWith('/') ? file.startsWith(owned) : file === owned)),
  );
  assert.deepEqual(appOwned, [], 'sync-base plans no app-owned file');
  assert.equal(readFileSync(join(appRoot, 'app.config.ts'), 'utf8').includes('pocket-synth'), true, 'dry run');
  console.log(`Passed sync-base dry run (${planned.length} base files differ from the last commit)`);

  // a real sync records the base commit and leaves the base-only tooling out
  run('git', ['add', '--all']);
  run('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', 'commit', '--quiet', '-m', 'Created']);
  run('node', ['scripts/sync-base.js', '--from', root]);
  const baseCommit = run('git', ['rev-parse', 'HEAD'], root).trim();
  assert.equal(readFileSync(join(appRoot, BASE_VERSION_FILE), 'utf8').trim(), baseCommit);
  for (const file of BASE_ONLY_FILES) assert.ok(!existsSync(join(appRoot, file)), `sync-base leaves out ${file}`);
  console.log('Passed sync-base records the base commit');
} finally {
  rmSync(appRoot, {recursive: true, force: true});
}
