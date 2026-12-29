// Prov av static/firebase-lagring.js utan nät. Kör: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const KOD = readFileSync(new URL('../static/firebase-lagring.js', import.meta.url), 'utf8');

// Laddar filen med en låtsad webbläsare och samlar det som skickas till Firestore
function ladda(svar) {
  const skickat = [];
  const window = {
    location: { href: 'https://exempel.se/', origin: 'https://exempel.se' },
    fetch: async (adress, init) => {
      skickat.push({ adress, kropp: JSON.parse(init.body) });
      return new Response(JSON.stringify(svar));
    },
  };
  new Function('window', KOD)(window);
  return { fetch: window.fetch, skickat };
}

const rad = (namn, mtime) => ({
  document: {
    fields: {
      filnamn: { stringValue: `${namn}.json` },
      mtime: { doubleValue: mtime },
      innehall: { mapValue: { fields: { groupName: { stringValue: namn }, slots: { mapValue: {} } } } },
    },
  },
});

test('en omgång framsidor hämtas i taget', async () => {
  const { fetch, skickat } = ladda([rad('Grupp 2', 1002.25), rad('Grupp 1', 1001.5)]);
  const svar = await (await fetch('/list-saved?antal=2')).json();
  assert.deepEqual(svar.map((f) => [f.groupName, f.mtime]), [['Grupp 2', 1002.25], ['Grupp 1', 1001.5]]);
  assert.equal(skickat[0].kropp.structuredQuery.limit, 2);
  assert.equal(skickat[0].kropp.structuredQuery.startAt, undefined);

  await fetch(`/list-saved?antal=2&fore=${svar[1].mtime}`);
  assert.deepEqual(skickat[1].kropp.structuredQuery.startAt, { values: [{ doubleValue: 1001.5 }], before: false });
});

test('en tom databas ger en tom lista', async () => {
  const { fetch } = ladda([{ readTime: '2026-01-01T00:00:00Z' }]);
  assert.deepEqual(await (await fetch('/list-saved?antal=60')).json(), []);
});

test('en okänd plats sparas aldrig', async () => {
  const { fetch, skickat } = ladda({});
  const svar = await fetch('/save', { method: 'POST', body: JSON.stringify({ groupName: 'A', slots: { undefined: null } }) });
  assert.equal(svar.status, 400);
  assert.equal(skickat.length, 0);
});
