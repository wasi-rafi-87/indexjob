import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOpportunityList, normalizeOpportunityRecord } from './opportunity-utils';

const valid = {
  id: 'op-1', title: 'Global Fellowship', provider: 'Foundation', kind: 'Fellowship', country: 'Global', deliveryMode: 'Online',
  eligibleCountries: ['Bangladesh'], eligibleCountriesBasis: 'Citizenship', targetFields: ['business'], targetLevels: ['Masters'],
  eligibilityCriteria: ['Bachelor degree'], applicationRequirements: ['CV'], benefits: ['Tuition support'], fundingCoverage: 'Tuition only',
  awardAmountMin: 5000, awardAmountMax: 10000, awardCurrency: 'USD', awardAmountRaw: 'USD 5,000 to 10,000', awardPeriod: 'Annual',
  deadline: '2027-01-30', duration: 'One year', applicationUrl: 'https://example.org/apply', sourceUrl: 'https://example.org/program',
  description: 'Details', stage: 'shortlisted', scheduledData: { appointedDate: '2026-12-01', action: 'Prepare Application' }, addedAt: '2026-11-21'
};

test('normalizes a complete opportunity while preserving valid structured facts and schedule', () => {
  const result = normalizeOpportunityRecord(valid);
  assert.ok(result);
  assert.equal(result.awardAmountMin, 5000);
  assert.equal(result.awardAmountMax, 10000);
  assert.equal(result.awardPeriod, 'Annual');
  assert.equal(result.scheduledData?.action, 'Prepare Application');
  assert.equal(result.applicationUrl, 'https://example.org/apply');
});

test('corrupt local opportunity data is normalized without poisoning analysis', () => {
  const result = normalizeOpportunityRecord({
    ...valid,
    awardAmountMin: -200,
    awardAmountMax: 100,
    deadline: '2026-02-31',
    stage: 'unknown-stage',
    fundingCoverage: 'invented',
    applicationUrl: 'javascript:alert(1)',
    scheduledData: { appointedDate: 'tomorrow', action: 'invented' },
    eligibilityCriteria: ['Bachelor degree', 42, null]
  });
  assert.ok(result);
  assert.equal(result.awardAmountMin, undefined);
  assert.equal(result.awardAmountMax, 100);
  assert.equal(result.deadline, undefined);
  assert.equal(result.stage, 'discovered');
  assert.equal(result.fundingCoverage, 'Not stated');
  assert.equal(result.applicationUrl, undefined);
  assert.equal(result.scheduledData, undefined);
  assert.deepEqual(result.eligibilityCriteria, ['Bachelor degree']);
});

test('rejects malformed records and safely filters a local storage list', () => {
  assert.equal(normalizeOpportunityRecord({ title: 'Missing ID' }), null);
  assert.equal(normalizeOpportunityRecord(null), null);
  assert.equal(normalizeOpportunityList([valid, null, { id: 'broken' }]).length, 1);
});
