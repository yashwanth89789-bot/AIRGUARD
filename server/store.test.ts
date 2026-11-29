import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createStore } from './store';

function withTempStore(fn: (store: ReturnType<typeof createStore>) => void) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'airguard-store-'));
  const storePath = path.join(tmpDir, 'store.json');
  const store = createStore(storePath, 'test-session-secret-0123456789abcdef');
  try {
    fn(store);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test('store registers, authenticates, rejects duplicate emails, and verifies HMAC tokens', () => {
  withTempStore((store) => {
    const reg = store.registerUser('Meera', 'meera@example.com', 'password123', 'hyderabad');
    assert.equal(reg.user.email, 'meera@example.com');
    assert.ok(reg.token.includes('.'));

    assert.throws(() => store.registerUser('Meera 2', 'MEERA@example.com', 'password123', 'hyderabad'), /EMAIL_EXISTS/);

    const badLogin = store.loginUser('meera@example.com', 'wrong-pass');
    assert.equal(badLogin, null);

    const goodLogin = store.loginUser('meera@example.com', 'password123');
    assert.equal(goodLogin?.user.id, reg.user.id);

    const verified = store.verifySessionToken(reg.token);
    assert.equal(verified?.id, reg.user.id);

    const tampered = `${reg.token.slice(0, -4)}zzzz`;
    assert.equal(store.verifySessionToken(tampered), null);
  });
});

test('store manages family profiles, carbon activities, and adopted routines per user', () => {
  withTempStore((store) => {
    const demo = store.loginOrCreateDemoCitizen('hyderabad');
    const initialFamily = store.getFamilyProfiles(demo.user.id);
    assert.ok(initialFamily.length >= 3);

    const addedFamily = store.addFamilyProfile(demo.user.id, {
      name: 'Kabir',
      role: 'School Commuter',
      ageGroup: '12 yrs',
      respiratorySensitivity: 'Elevated',
      outdoorWindow: '07:15 – 08:00',
      commuteMode: 'Metro',
      notes: 'Avoids main highway walk',
    });
    assert.equal(addedFamily.length, initialFamily.length + 1);

    const removedFamily = store.removeFamilyProfile(demo.user.id, addedFamily[addedFamily.length - 1].id);
    assert.equal(removedFamily.length, initialFamily.length);

    const beforeActs = store.getActivities(demo.user.id);
    const afterActs = store.addActivity(demo.user.id, {
      title: 'Cycled to market',
      category: 'Transport',
      co2eDeltaKg: -0.9,
      assumptionNote: '6 km cycle vs car',
    });
    assert.equal(afterActs.length, beforeActs.length + 1);
    assert.equal(afterActs[0].title, 'Cycled to market');

    const toggledOff = store.toggleAdoptedRoutine(demo.user.id, 'rec-commute-metro');
    assert.equal(toggledOff.includes('rec-commute-metro'), false);
    const toggledOn = store.toggleAdoptedRoutine(demo.user.id, 'rec-commute-metro');
    assert.equal(toggledOn.includes('rec-commute-metro'), true);
  });
});

test('store persists community reports, upvotes, and cleanup campaign memberships', () => {
  withTempStore((store) => {
    const reg = store.registerUser('Karthik', 'karthik@example.com', 'password123', 'hyderabad');
    const report = store.createCommunityReport(reg.user, {
      cityId: 'hyderabad',
      neighborhood: 'Gachibowli Circle',
      lat: 17.44,
      lng: 78.35,
      category: 'Construction Dust',
      severity: 'High',
      description: 'Uncovered gravel trucks near flyover.',
      anonymous: false,
    });
    assert.equal(report.authorLabel, 'Karthik');
    assert.equal(report.upvotes, 1);

    const upvoted = store.upvoteCommunityReport(report.id);
    assert.equal(upvoted?.upvotes, 2);

    const joined = store.toggleCampaignMembership(reg.user.id, 'camp-1');
    assert.equal(joined?.joined, true);
    assert.equal(joined?.participants, 49);

    const left = store.toggleCampaignMembership(reg.user.id, 'camp-1');
    assert.equal(left?.joined, false);
    assert.equal(left?.participants, 48);
  });
});
