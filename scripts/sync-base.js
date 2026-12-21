// Brings an app made from this base up to date with the base's own files (the kit, the test harness, CI, the shell).
//   npm run sync-base                      the base's main branch from GitHub
//   npm run sync-base -- --ref v2          another branch or tag
//   npm run sync-base -- --from ../base    another clone (a path or git URL); its committed files, not its worktree
//   npm run sync-base -- --dry-run         list what would change, change nothing
// Only BASE_OWNED_PATHS are written: the app's own files (app.config.ts, src/app, src/model, src/ui, src/styles,
// brand/, its docs, test/support/scenes.js and groups.js, package.json) are never touched. Folders in
// MIRRORED_DIRECTORIES become exact copies (a file the base removed goes); other folders only gain and update files,
// so an app's own workflows beside the base's stay. package.json differences are listed, not applied.
// Refuses to run while a base-owned path has uncommitted changes (they would be overwritten). Records the base commit
// it synced from in .base-version. Afterwards: review the diff, `npm install && npm run check && npm test`, commit.
import {execFileSync} from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, isAbsolute, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

export const BASE_REPOSITORY = 'https://github.com/GabeMoraru/base-ios-web-app';

/** what the base owns, the same in every app: files, and folders (ending in /) */
export const BASE_OWNED_PATHS = [
  // the kit: app-agnostic code (layers in CLAUDE-KIT.md)
  'src/kit/',
  // the shell, build and checks
  'index.html',
  'vite.config.ts',
  'svelte.config.js',
  'tsconfig.json',
  'eslint.config.js',
  '.prettierrc.json',
  '.prettierignore',
  'public/sw.js',
  'scripts/app-shell.js',
  'scripts/parallel.js',
  'scripts/assets.js',
  'scripts/sync-base.js',
  // the test harness and the tests every app keeps (they read the app through test/support/scenes.js)
  'test/support/app.js',
  'test/support/crawl.js',
  'test/support/setup.js',
  'test/support/firebase.js',
  'test/support/rules.js',
  'test/taps.js',
  'test/motion.js',
  'test/mobile.js',
  'test/docs.js',
  'test/conventions.js',
  'test/stage.js',
  'test/assets.js',
  'test/build.js',
  'test/install.js',
  // the sync backend's rules and emulators (the document layout of src/kit/backend/cloud.svelte.ts)
  'firestore.rules',
  'firebase.json',
  // CI, auto-merge, deploy; agent tooling; the kit's docs
  '.github/',
  '.claude/hooks/',
  '.claude/settings.json',
  'CLAUDE-KIT.md',
  'BACKEND.md',
];
// base-only, never synced (create-app removes them from a new app): scripts/create-app.js, test/create-app.js
/** the base commit an app was last synced to */
export const BASE_VERSION_FILE = '.base-version';
/** folders the base owns whole: after a sync they hold exactly the base's files */
export const MIRRORED_DIRECTORIES = ['src/kit/'];
/** never written, whatever a future BASE_OWNED_PATHS says: the app's identity, code, look, docs and test choices */
export const APP_OWNED_PATHS = [
  'app.config.ts',
  'package.json',
  'package-lock.json',
  'src/app/',
  'src/model/',
  'src/ui/',
  'src/styles/',
  'src/main.ts',
  'src/App.svelte',
  'brand/',
  'public/icons/',
  'public/splash/',
  'test/support/scenes.js',
  'test/support/groups.js',
  'CLAUDE.md',
  'PRODUCT.md',
  'DESIGN.md',
  'README.md',
];
const isUnder = (path, owned) => (owned.endsWith('/') ? path.startsWith(owned) : path === owned);
for (const owned of BASE_OWNED_PATHS)
  if (APP_OWNED_PATHS.some((app) => isUnder(owned, app) || isUnder(app, owned)))
    throw new Error(`sync-base: ${owned} is both base-owned and app-owned`);

/** every file under `root` at `path` (a file or a folder ending in /), relative to root */
function filesAt(root, path) {
  const full = join(root, path);
  if (!existsSync(full)) return [];
  if (!statSync(full).isDirectory()) return [path];
  return readdirSync(full, {recursive: true})
    .map((name) => join(path, String(name)))
    .filter((file) => statSync(join(root, file)).isFile());
}
const sameContent = (a, b) => existsSync(a) && existsSync(b) && readFileSync(a).equals(readFileSync(b));

/** What a sync from `baseRoot` into `appRoot` changes: [{file, change: 'add' | 'update' | 'remove'}]. */
export function plannedChanges(baseRoot, appRoot) {
  const changes = [];
  for (const owned of BASE_OWNED_PATHS) {
    const baseFiles = filesAt(baseRoot, owned);
    for (const file of baseFiles)
      if (!sameContent(join(baseRoot, file), join(appRoot, file)))
        changes.push({file, change: existsSync(join(appRoot, file)) ? 'update' : 'add'});
    if (MIRRORED_DIRECTORIES.includes(owned))
      for (const file of filesAt(appRoot, owned)) if (!baseFiles.includes(file)) changes.push({file, change: 'remove'});
  }
  return changes;
}

/** dependency versions and npm scripts the base has and the app lacks or pins differently */
export function packageDifferences(baseRoot, appRoot) {
  const basePackage = JSON.parse(readFileSync(join(baseRoot, 'package.json'), 'utf8')),
    appPackage = JSON.parse(readFileSync(join(appRoot, 'package.json'), 'utf8'));
  const notes = [];
  for (const field of ['dependencies', 'devDependencies'])
    for (const [name, version] of Object.entries(basePackage[field] ?? {})) {
      const appVersion = appPackage.dependencies?.[name] ?? appPackage.devDependencies?.[name];
      if (appVersion !== version) notes.push(`${field} ${name}: base ${version}, app ${appVersion ?? 'missing'}`);
    }
  for (const [name, command] of Object.entries(basePackage.scripts ?? {}))
    if (appPackage.scripts?.[name] !== command) notes.push(`script "${name}": base runs \`${command}\``);
  return notes;
}

function parseArguments(argv) {
  const options = {ref: '', from: BASE_REPOSITORY, dryRun: false, appRoot: process.cwd()};
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === '--dry-run') options.dryRun = true;
    else if (argument === '--ref' || argument === '--from' || argument === '--app') {
      const value = argv[++index];
      if (!value) throw new Error(`sync-base: ${argument} needs a value`);
      options[{'--ref': 'ref', '--from': 'from', '--app': 'appRoot'}[argument]] = value;
    } else throw new Error(`sync-base: unknown argument ${argument} (see the header of scripts/sync-base.js)`);
  }
  return options;
}

function syncBase({ref, from, dryRun, appRoot}) {
  const git = (args, cwd = appRoot) => execFileSync('git', args, {cwd, encoding: 'utf8', stdio: 'pipe'});
  // a local path is cloned as a URL so --depth applies (a plain path clones every object)
  const isLocalPath = !/^[a-z]+:\/\//i.test(from) && !/^[\w.-]+@/.test(from);
  const source = isLocalPath ? pathToFileURL(resolve(appRoot, from)).href : from;
  const baseRoot = mkdtempSync(join(tmpdir(), 'base-sync-'));
  try {
    // no --ref: the base repository's main, or a local checkout as it stands (its HEAD, even detached, as in CI)
    const branch = ref || (isLocalPath ? '' : 'main');
    git(['clone', '--quiet', '--depth', '1', ...(branch ? ['--branch', branch] : []), source, baseRoot], tmpdir());
    const baseCommit = git(['rev-parse', 'HEAD'], baseRoot).trim();
    const versionPath = join(appRoot, BASE_VERSION_FILE);
    const lastSynced = existsSync(versionPath) ? readFileSync(versionPath, 'utf8').trim() : 'never synced';
    console.log(`Base commit ${baseCommit} (this app: ${lastSynced}).`);
    const changes = plannedChanges(baseRoot, appRoot);
    const packageNotes = packageDifferences(baseRoot, appRoot);
    const summary = changes.map(({file, change}) => `  ${change.padEnd(6)} ${file}`).join('\n');
    console.log(changes.length ? `Base files that differ (${from} ${ref}):\n${summary}` : 'Base files: up to date.');
    if (packageNotes.length)
      console.log(`package.json (not changed; apply by hand):\n${packageNotes.map((n) => '  ' + n).join('\n')}`);
    if (dryRun) return changes;

    if (changes.length) {
      const uncommitted = git(['status', '--porcelain', '--', ...BASE_OWNED_PATHS]).trim();
      if (uncommitted)
        throw new Error(`sync-base: commit or stash these first, a sync would overwrite them:\n${uncommitted}`);
      for (const {file, change} of changes) {
        const target = join(appRoot, file);
        if (change === 'remove') rmSync(target);
        else {
          mkdirSync(dirname(target), {recursive: true});
          cpSync(join(baseRoot, file), target);
        }
      }
    }
    writeFileSync(versionPath, baseCommit + '\n');
    if (changes.length) {
      console.log(`\nSynced ${changes.length} files. Next: review \`git diff\`, then`);
      console.log('  npm install && npm run check && npm test');
      console.log(`and commit with ${BASE_VERSION_FILE} ("Sync base").`);
    }
    return changes;
  } finally {
    rmSync(baseRoot, {recursive: true, force: true});
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const options = parseArguments(process.argv.slice(2));
  if (!isAbsolute(options.appRoot)) options.appRoot = resolve(options.appRoot);
  if (!existsSync(join(options.appRoot, 'app.config.ts')))
    throw new Error(`sync-base: run it in an app made from the base (no app.config.ts in ${options.appRoot})`);
  // a relative --from is read against where the command was typed
  if (existsSync(resolve(options.from))) options.from = resolve(options.from);
  syncBase(options);
}
