// Run with Playwright. Sign-in and sync (src/kit/backend/cloud.svelte.ts) against the in-memory stand-in
// (test/support/firebase.js): with no backend Settings offers no sign-in; signed in, a change reaches the account and a
// second device; between copies the newer wins; a change made before the server answers waits, then goes; a refused write
// keeps the change on the device; sign-out with unsent changes asks first, then forgets the device's copy; a failed
// sign-out says so.
import assert from 'node:assert/strict';
import open, {launch, newPhonePage} from './support/app.js';
import fakeFirebase from './support/firebase.js';

const EMAIL = 'friend@example.com';
const ideaTitles = (page) => page.evaluate(() => T.board.value.ideas.map((idea) => idea.title));
const ideasDocumentPath = (page, uid) => page.evaluate((uid) => `users/${uid}/docs/${T.storageKey('ideas', 1)}`, uid);
const boardJson = (...titles) =>
  JSON.stringify({
    ideas: titles.map((title, index) => ({id: 'remote' + index, title, note: '', favorite: false, createdAt: 1})),
  });

const browser = await launch({webgl: false});
try {
  // ---- no backend: no sign-in offered
  const plain = await newPhonePage(browser);
  await open(plain);
  await plain.locator('#openSettings').click();
  await plain.locator('[role=dialog]').waitFor();
  assert.equal(await plain.locator('#signIn').count(), 0, 'no backend: Settings offers no sign-in');
  assert.deepEqual(plain.errors, []);
  await plain.context().close();
  console.log('Passed no backend, no sign-in');

  // ---- sign in from Settings; a new idea reaches the account
  const phone = await newPhonePage(browser);
  await phone.addInitScript(fakeFirebase, {});
  await open(phone);
  await phone.locator('#openSettings').click();
  await phone.evaluate((email) => (window.googleAs = email), EMAIL);
  await phone.locator('#signIn').click();
  await phone.locator('#signOut').waitFor({timeout: 3000});
  const uid = await phone.evaluate(() => window.firebaseStandIn.currentUser.uid);
  await phone.keyboard.press('Escape');
  await phone.evaluate(() => T.addIdeaTitled('Synced idea'));
  const path = await ideasDocumentPath(phone, uid);
  await phone.waitForFunction((path) => window.firebaseStandIn.documents()[path]?.j.includes('Synced idea'), path, {
    timeout: 3000,
  });
  assert.equal(
    await phone.evaluate(() => T.accountToken()),
    'token of ' + uid,
    'proof of who is signed in, for a server',
  );
  console.log('Passed sign-in, and a change reaches the account');

  // ---- a second device, signed in to the same account, gets it
  const docs = await phone.evaluate(() => window.firebaseStandIn.documents());
  const second = await newPhonePage(browser);
  await second.addInitScript(fakeFirebase, {uid, email: EMAIL, docs});
  await open(second);
  await second.waitForFunction(() => T.board.value.ideas.some((idea) => idea.title === 'Synced idea'), null, {
    timeout: 3000,
  });
  console.log('Passed a second device gets the account’s copy');

  // ---- the newer copy wins, whole; an older one is ignored
  await second.evaluate(({path, j}) => window.firebaseStandIn.remoteWrite(path, {updatedAt: Date.now() + 60_000, j}), {
    path,
    j: boardJson('From the other phone'),
  });
  await second.waitForFunction(() => T.board.value.ideas[0]?.title === 'From the other phone', null, {timeout: 3000});
  await second.evaluate(({path, j}) => window.firebaseStandIn.remoteWrite(path, {updatedAt: 1, j}), {
    path,
    j: boardJson('Stale'),
  });
  await second.waitForTimeout(300);
  assert.deepEqual(await ideaTitles(second), ['From the other phone'], 'an older copy never replaces a newer one');
  console.log('Passed the newer copy wins');

  // ---- on a weak signal (snapshots from the cache only) a change waits on the device, then goes once the server answers
  const slow = await newPhonePage(browser);
  await slow.addInitScript(fakeFirebase, {uid, email: EMAIL, docs, serverAfterMs: 4000});
  await open(slow);
  await slow.evaluate(() => T.addIdeaTitled('Made offline'));
  const sentEarly = await slow.evaluate(
    (path) => window.firebaseStandIn.documents()[path].j.includes('Made offline'),
    path,
  );
  assert.equal(sentEarly, false, 'nothing is sent before the server’s copy is known');
  await slow.waitForFunction((path) => window.firebaseStandIn.documents()[path].j.includes('Made offline'), path, {
    timeout: 8000,
  });
  assert.deepEqual(slow.errors, []);
  await slow.context().close();
  console.log('Passed a change made before the server answers is sent once it does');

  // ---- a refused write keeps the change on the device and says so
  await second.evaluate(() => (window.refuseWrites = true));
  await second.evaluate(() => T.addIdeaTitled('Kept here'));
  await second.waitForFunction(() => T.account.message !== '', null, {timeout: 3000});
  assert.ok((await ideaTitles(second)).includes('Kept here'), 'a refused change stays on the device');
  assert.ok(
    await second.evaluate(() => localStorage.getItem(T.storageKey('ideas', 1)).includes('Kept here')),
    'and stays saved there',
  );
  console.log('Passed a refused write stays on the device');

  // ---- sign out: with changes the account hasn't received it says so and asks again; then the device's copy and the
  // account's cache go
  await second.evaluate(() => {
    window.refuseWrites = false;
    window.writesHang = true;
  });
  await second.locator('#openSettings').click();
  await second.locator('#signOut').click();
  await second
    .locator('#signOutAnyway')
    .waitFor({timeout: 8000})
    .catch(() => assert.fail('unsent changes: Settings offers to sign out anyway'));
  await Promise.all([second.waitForEvent('load'), second.locator('#signOutAnyway').click()]);
  await second.waitForFunction(() => window.T);
  assert.deepEqual(await ideaTitles(second), [], 'signed out: the device forgot the account’s ideas');
  assert.equal(
    await second.evaluate(() => localStorage.getItem(T.storageKey('ideas', 1))),
    null,
    'nothing saved remains',
  );
  assert.equal(await second.evaluate(() => sessionStorage.getItem('standInCacheCleared')), '1', 'cache cleared');
  assert.equal(await second.evaluate(() => T.account.signedIn), false);
  assert.equal(await second.evaluate(() => T.accountToken().catch((error) => error.code)), 'unauthenticated');
  console.log('Passed sign-out forgets the device’s copy');

  // ---- a sign-out that fails says so and stays signed in
  await phone.evaluate(() => (window.signOutError = 'auth/network-request-failed'));
  await phone.locator('#openSettings').click();
  await phone.locator('#signOut').click();
  await phone.waitForFunction(() => T.account.message !== '', null, {timeout: 5000});
  assert.equal(await phone.evaluate(() => T.account.signedIn), true, 'a failed sign-out stays signed in');
  console.log('Passed a failed sign-out says so');

  assert.deepEqual([...phone.errors, ...second.errors], []);
} finally {
  await browser.close();
}
