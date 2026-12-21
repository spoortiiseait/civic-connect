import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATEGORY_DEPARTMENT_MAP,
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
} from '../src/utils/constants.js';
import { formatDateShort, normalizeApiOrigin, resolveMediaUrl } from '../src/utils/formatters.js';
import { isComplaintOwner } from '../src/utils/ownership.js';
import { HELPDESK_SUGGESTIONS, matchLocalHelpdeskFaq } from '../src/utils/helpdeskFaq.js';
import { TRANSLATIONS } from '../src/utils/translations.js';

function collectKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

test('All 9 complaint categories map to a municipal department', () => {
  assert.equal(COMPLAINT_CATEGORIES.length, 9);
  for (const cat of COMPLAINT_CATEGORIES) {
    assert.ok(CATEGORY_DEPARTMENT_MAP[cat], `Missing department mapping for ${cat}`);
  }
});

test('EN, KN, and HI translations cover identical keys and all categories/statuses', () => {
  const enKeys = collectKeys(TRANSLATIONS.en);
  const knKeys = collectKeys(TRANSLATIONS.kn);
  const hiKeys = collectKeys(TRANSLATIONS.hi);

  assert.deepEqual(knKeys, enKeys, 'Kannada translation keys diverge from English');
  assert.deepEqual(hiKeys, enKeys, 'Hindi translation keys diverge from English');

  for (const lang of ['en', 'kn', 'hi']) {
    for (const cat of COMPLAINT_CATEGORIES) {
      assert.ok(TRANSLATIONS[lang].categories[cat], `Missing ${lang} category translation for ${cat}`);
    }
    for (const st of COMPLAINT_STATUSES) {
      assert.ok(TRANSLATIONS[lang].statuses[st], `Missing ${lang} status translation for ${st}`);
    }
  }
});

test('Formatter helpers return valid strings safely', () => {
  assert.equal(formatDateShort(null), '—');
  assert.equal(resolveMediaUrl('/uploads/demo/pothole_sample.jpg'), '/uploads/demo/pothole_sample.jpg');
  assert.equal(normalizeApiOrigin('https://civic-connect-api.onrender.com/'), 'https://civic-connect-api.onrender.com');
  assert.equal(normalizeApiOrigin('https://civic-connect-api.onrender.com/api'), 'https://civic-connect-api.onrender.com');
  assert.equal(normalizeApiOrigin('https://civic-connect-api.onrender.com/api/'), 'https://civic-connect-api.onrender.com');
});

test('isComplaintOwner handles integer/string IDs, backend is_owner flag, and unauthenticated state', () => {
  assert.equal(isComplaintOwner({ is_owner: true }, null, true), true);
  assert.equal(isComplaintOwner({ is_owner: true }, { id: 1 }, false), false);
  assert.equal(isComplaintOwner({ citizen_id: 5 }, { id: '5' }, true), true);
  assert.equal(isComplaintOwner({ citizen_id: 'abc-123' }, { id: 'abc-123' }, true), true);
  assert.equal(isComplaintOwner({ citizen_id: 4 }, { id: 1 }, true), false);
  assert.equal(isComplaintOwner({ citizen_id: null }, { id: 1 }, true), false);
  assert.equal(isComplaintOwner(null, { id: 1 }, true), false);
});

test('Helpdesk offline FAQ knowledge base answers EN, KN, and HI suggested FAQs accurately', () => {
  for (const lang of ['en', 'kn', 'hi']) {
    const suggestions = HELPDESK_SUGGESTIONS[lang];
    assert.equal(suggestions.length, 4);
    for (const q of suggestions) {
      const match = matchLocalHelpdeskFaq(q, lang);
      assert.ok(match, `Expected local FAQ match for (${lang}): ${q}`);
      assert.equal(match.language, lang);
      assert.equal(match.source, 'local_faq');
      assert.ok(match.reply.length > 20);
    }
  }
  // Alternate phrasing compatibility
  assert.ok(matchLocalHelpdeskFaq('How to track my complaint?', 'en'));
  // Free-text query not in the 4 core FAQs returns null so it goes to backend
  assert.equal(matchLocalHelpdeskFaq('Show average SLA hours in Ward 10', 'en'), null);
});
