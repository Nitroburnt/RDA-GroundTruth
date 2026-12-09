import assert from 'node:assert/strict';
import { test } from 'node:test';
import { locationContext, placeQuery } from '../src/lib/location-search';

test('place searches support partial words and place names in different scripts', () => {
  assert.equal(placeQuery('  New Del '), 'New:* & Del:*');
  assert.equal(placeQuery('मुंबई'), 'मुंबई:*');
  assert.equal(placeQuery('   '), '');
});

test('place searches treat punctuation as text separators, not search operators', () => {
  assert.equal(placeQuery("Pune | !Delhi:*"), 'Pune:* & Delhi:*');
});

test('the result context identifies state and district for similarly named places', () => {
  assert.equal(locationContext({name:'Rampur',region:'Bihar',district:'Patna',country:'India',feature:'P.PPL'}),
    'Populated place · Patna · Bihar · India');
});
