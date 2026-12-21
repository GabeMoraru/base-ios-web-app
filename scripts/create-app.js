// Turns a fresh copy of the base (GitHub: "Use this template") into a new app, in place:
//   npm run create-app -- --name "Pocket Synth" --short-name "Synth" --slug pocket-synth \
//     --description "A synth in your pocket." [--background #0b0b10] [--accent #ff8a65] [--keep-starter] [--skip-assets]
// - app.config.ts: name, shortName, slug (= the GitHub repository and Pages path), description, colors
// - src/styles/theme.css: --color-background and --color-accent follow the colors
// - package.json name and description, README.md's title, a fresh PRODUCT.md to fill in
// - unless --keep-starter: the starter's idea board goes (its model, state, screens, sheet, tests); the home screen
//   becomes a blank one that links to the Playground (3D) and Settings. src/ui/scenes/ stays as examples.
// - the icons and launch screens are rendered again for the new name and colors (npm run assets), unless --skip-assets
// Every edit checks the text it expects is there and stops with a clear error when it is not (the base changed and
// this script did not keep up): nothing is skipped silently.
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

/** the starter's idea board: removed unless --keep-starter */
export const STARTER_FILES = [
  'src/model/ideas.ts',
  'src/app/ideas.svelte.ts',
  'src/ui/parts/IdeaRow.svelte',
  'src/ui/screens/IdeaScreen.svelte',
  'src/ui/sheets/AddIdeaSheet.svelte',
  // the account test syncs the idea board: an app that turns sync on writes its own (BACKEND.md)
  'test/account.js',
];
/** names only the starter defines: code still naming one after the removal is reported */
const STARTER_NAMES =
  /\b(ideas\.svelte|model\/ideas|IdeaRow|IdeaScreen|AddIdeaSheet|addIdeaTitled|openAddIdea|ideaById)\b/;

const USAGE = `usage: npm run create-app -- --name "Pocket Synth" --short-name "Synth" --slug pocket-synth \\
  --description "One sentence." [--background #0b0b10] [--accent #ff8a65] [--keep-starter] [--skip-assets]`;

export function parseArguments(argv) {
  const options = {keepStarter: false, skipAssets: false};
  const valued = {
    '--name': 'name',
    '--short-name': 'shortName',
    '--slug': 'slug',
    '--description': 'description',
    '--background': 'backgroundColor',
    '--accent': 'accentColor',
    '--root': 'root',
  };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === '--keep-starter') options.keepStarter = true;
    else if (argument === '--skip-assets') options.skipAssets = true;
    else if (argument in valued) {
      const value = argv[++index];
      if (value === undefined) throw new Error(`create-app: ${argument} needs a value\n${USAGE}`);
      options[valued[argument]] = value;
    } else throw new Error(`create-app: unknown argument ${argument}\n${USAGE}`);
  }
  for (const required of ['name', 'shortName', 'slug', 'description'])
    if (!options[required]?.trim()) throw new Error(`create-app: --${kebab(required)} is required\n${USAGE}`);
  if (options.shortName.length > 12)
    throw new Error(`create-app: --short-name "${options.shortName}" is over 12 characters (iOS truncates it)`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(options.slug))
    throw new Error(`create-app: --slug "${options.slug}" must be lowercase letters, digits and single dashes`);
  for (const color of ['backgroundColor', 'accentColor'])
    if (options[color] !== undefined && !/^#[0-9a-f]{6}$/i.test(options[color]))
      throw new Error(`create-app: --${color === 'backgroundColor' ? 'background' : 'accent'} must look like #1a2b3c`);
  return options;
}
const kebab = (name) => name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());

/** a single-quoted JS string, as Prettier writes it */
const quoted = (text) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** replaces exactly one match of `pattern` in `file` with `replacement`; throws when there is none (or several) */
function replaceOnce(root, file, pattern, replacement) {
  const path = join(root, file);
  if (!existsSync(path)) throw new Error(`create-app: ${file} is missing`);
  const text = readFileSync(path, 'utf8');
  const matches = text.match(new RegExp(pattern.source, pattern.flags.replace('g', '') + 'g')) ?? [];
  if (matches.length !== 1)
    throw new Error(
      `create-app: expected one ${pattern} in ${file}, found ${matches.length}: update scripts/create-app.js`,
    );
  writeFileSync(path, text.replace(pattern, replacement));
}

function rewriteIdentity(root, options) {
  const configFields = {
    name: options.name,
    shortName: options.shortName,
    description: options.description,
    slug: options.slug,
    backgroundColor: options.backgroundColor,
    accentColor: options.accentColor,
  };
  for (const [field, value] of Object.entries(configFields))
    if (value !== undefined)
      replaceOnce(root, 'app.config.ts', new RegExp(`^(  ${field}: )'[^'\\n]*',$`, 'm'), `$1${quoted(value)},`);
  if (options.backgroundColor)
    replaceOnce(root, 'src/styles/theme.css', /(--color-background: )#[0-9a-f]{6};/i, `$1${options.backgroundColor};`);
  if (options.accentColor) {
    replaceOnce(root, 'src/styles/theme.css', /(--color-accent: )#[0-9a-f]{6};/i, `$1${options.accentColor};`);
    // the pressed accent follows the new one instead of keeping the base's blue
    replaceOnce(
      root,
      'src/styles/theme.css',
      /(--color-accent-strong: )[^;]+;/,
      '$1color-mix(in srgb, var(--color-accent) 82%, black);',
    );
  }

  const packagePath = join(root, 'package.json');
  const packageJson = JSON.parse(readFileSync(packagePath, 'utf8'));
  packageJson.name = options.slug;
  packageJson.description = `${options.name}: ${options.description}`;
  writeFileSync(packagePath, JSON.stringify(packageJson, null, 2) + '\n');

  replaceOnce(root, 'README.md', /^# .*$/m, `# ${options.name}`);
  writeFileSync(join(root, 'PRODUCT.md'), productTemplate(options));
}

const productTemplate = ({name, description}) => `# ${name}

${description}

<!-- The owner's brief: agents read this before designing or building. Replace every TODO, keep it short. -->

## Platform

Web, used on iPhone from Safari's Add to Home Screen icon (standalone, offline-capable). Desktop works but is out of
scope.

## Users

TODO: who uses it (friends, family, just me), when and where (on the couch, at the gym, in ten spare minutes).

## Product Purpose

TODO: what it does in one paragraph, and what success looks like for a user.

## Capabilities and Constraints

- TODO: the features, each one line.
- Saves: TODO: device only, or synced to an account (BACKEND.md).
- Every tap that changes the screen animates; test/taps.js enforces it.

## Brand Commitments

- TODO: the look and feel in a few words (DESIGN.md holds the tokens).

## Product Principles

- TODO: two to four rules that settle design arguments.
`;

const BLANK_HOME = `<!-- The home screen. Start the app here: replace this content, keep the Screen (it owns the safe areas, the top bar
     and the scroll edge). The Playground and src/ui/scenes/ are working 2D and 3D examples to copy or delete. -->
<script lang="ts">
  import appConfig from '../../../app.config.ts';
  import {navigator} from '../../app/navigation.ts';
  import Screen from '../../kit/ui/Screen.svelte';
  import Icon from '../parts/Icon.svelte';
  import {openSettings} from '../sheets/index.ts';
</script>

<Screen id="home" title={appConfig.name} largeTitle>
  {#snippet actions()}
    <button class="barButton" id="openSettings" aria-label="Settings" onclick={openSettings}>
      <Icon name="settings" />
    </button>
  {/snippet}

  <p class="lead">{appConfig.description}</p>
  <ul class="group">
    <li>
      <button class="groupRow" id="openPlayground" onclick={() => navigator.push({screen: 'playground'})}>
        <Icon name="cube" />Playground<span class="detail"><Icon name="chevron" /></span>
      </button>
    </li>
  </ul>
</Screen>

<style>
  .lead {
    margin: 0 0 var(--space-6);
    color: var(--color-text-muted);
  }
</style>
`;

const BLANK_SCENES = `// The app's moments to test from (app-owned: list your screens and sheets here). Each scene is built in the page from
// the app's own modules (window.T) and real state, then shown. Waits that the app makes on its own are held still
// (T.pace.scale), so what a tap changes is the tap's own doing. Used by taps.js, motion.js and mobile.js: a new
// screen, sheet or state worth tapping through gets a scene, or the crawlers never see it.

/** Runs in the page: builds and shows scene \`name\`. Returns a short description. */
export function showScene(name) {
  const {pace, navigator, openSettings, sheets} = T;
  // app waits about 30 minutes long: nothing happens by itself while a scene is open
  pace.scale = 500;
  sheets.open.length = 0;
  switch (name) {
    case 'home':
      navigator.resetTo({screen: 'home'});
      break;
    case 'playground':
      navigator.resetTo({screen: 'home'}, {screen: 'playground'});
      break;
    case 'settings':
      navigator.resetTo({screen: 'home'});
      void openSettings();
      break;
    default:
      throw new Error('unknown scene ' + name);
  }
  return name;
}

/** every scene the crawlers and the fit test visit */
export const SCENES = ['home', 'playground', 'settings'];
`;

const MODEL_TEST = `// Run in Node: the model is pure (eslint.config.js keeps it so), so its rules are tested without a browser.
// Every src/model/ file imports here as plain Node (no DOM, no runes). Add a case per rule as the model grows.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';

const modelFiles = readdirSync(new URL('../src/model/', import.meta.url)).filter((name) => name.endsWith('.ts'));
for (const name of modelFiles) {
  const exported = await import(new URL('../src/model/' + name, import.meta.url).href);
  assert.ok(Object.keys(exported).length, \`src/model/\${name} exports something\`);
}
console.log(\`Passed model: \${modelFiles.length} files import in Node\`);
`;

const DEFAULT_GUIDE_SHEET = `<!-- Add to Home Screen. Give HomeScreenGuide a \`preview\` snippet: your first screen in miniature. -->
<script lang="ts">
  import type {SheetProps} from '../../kit/sheets.svelte.ts';
  import HomeScreenGuide from '../../kit/ui/HomeScreenGuide.svelte';

  let {close}: SheetProps = $props();
</script>

<HomeScreenGuide ondone={close} />
`;

function removeStarter(root) {
  for (const file of STARTER_FILES) {
    if (!existsSync(join(root, file))) throw new Error(`create-app: starter file ${file} is missing`);
    rmSync(join(root, file));
  }
  writeFileSync(join(root, 'src/ui/screens/Home.svelte'), BLANK_HOME);
  replaceOnce(root, 'src/App.svelte', /^ {2}import IdeaScreen from '\.\/ui\/screens\/IdeaScreen\.svelte';\n/m, '');
  replaceOnce(root, 'src/App.svelte', /^\{:else if route\.screen === 'idea'\}\n.*\n/m, '');
  replaceOnce(
    root,
    'src/app/navigation.ts',
    /^export type AppRoute = .*;$/m,
    "export type AppRoute = {screen: 'home'} | {screen: 'playground'};",
  );
  replaceOnce(root, 'src/ui/sheets/index.ts', /^import AddIdeaSheet from '\.\/AddIdeaSheet\.svelte';\n/m, '');
  replaceOnce(root, 'src/ui/sheets/index.ts', /^export const openAddIdea = .*\n/m, '');
  replaceOnce(root, 'test/support/groups.js', /'test\/account\.js', /, '');
  // the guide's miniature of the starter's home: the kit's default miniature (icon and name) until the app draws its own
  writeFileSync(join(root, 'src/ui/sheets/HomeScreenGuideSheet.svelte'), DEFAULT_GUIDE_SHEET);
  writeFileSync(join(root, 'test/support/scenes.js'), BLANK_SCENES);
  writeFileSync(join(root, 'test/model.js'), MODEL_TEST);
}

/** files under `folder` that still name the starter after its removal */
function starterLeftovers(root, folder) {
  const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard', folder], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((file) => file && existsSync(join(root, file)));
  return tracked.filter((file) => STARTER_NAMES.test(readFileSync(join(root, file), 'utf8')));
}

export function createApp(options) {
  const root = resolve(options.root ?? process.cwd());
  if (!existsSync(join(root, 'app.config.ts'))) throw new Error(`create-app: no app.config.ts in ${root}`);
  rewriteIdentity(root, options);
  if (!options.keepStarter) {
    removeStarter(root);
    // app code naming the starter would not compile: stop
    const leftovers = starterLeftovers(root, 'src');
    if (leftovers.length)
      throw new Error(
        `create-app: these still use the removed starter (adapt them, or run with --keep-starter):\n  ${leftovers.join('\n  ')}`,
      );
    // a test naming it fails when run: say which
    const testLeftovers = starterLeftovers(root, 'test');
    if (testLeftovers.length)
      console.warn(`These tests still name the removed starter; adapt them:\n  ${testLeftovers.join('\n  ')}`);
  }
  execFileSync('npx', ['prettier', '--write', '--log-level', 'warn', 'app.config.ts', 'src', 'test'], {cwd: root});
  if (!options.skipAssets && existsSync(join(root, 'scripts/assets.js')))
    execFileSync('node', ['scripts/assets.js'], {cwd: root, stdio: 'inherit'});
  return root;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  if (process.argv.includes('--help')) {
    console.log(USAGE);
    process.exit(0);
  }
  const options = parseArguments(process.argv.slice(2));
  createApp(options);
  console.log(`
${options.name} is set up. Next:
  1. Draw the icon: brand/icon.svg, then \`npm run assets\` (icons and launch screens; commit them).
  2. Fill in PRODUCT.md (the brief) and DESIGN.md (the look); tune src/styles/theme.css.
  3. \`npm run dev\` and open http://<this-mac>.local:5173 on your iPhone (same Wi-Fi).
  4. \`npm run check && npm test\`, then commit.
  5. GitHub: \`gh repo create ${options.slug} --public --source . --push\`
     Pages: \`gh api -X POST repos/OWNER/${options.slug}/pages -f build_type=workflow\`
     (the app publishes at https://OWNER.github.io/${options.slug}/ after each merge to main).
  6. Sign-in and sync, if the app needs them: the enable-backend skill.`);
}
