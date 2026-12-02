import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_USER_PROFILE } from './assessment-engine';
import { mergeCvProfile } from './profile-merge';

test('CV merge preserves manually calibrated fields when the new CV omits them', () => {
  const current = {
    ...DEFAULT_USER_PROFILE,
    fullName: 'A Person',
    targetRole: 'Strategy Analyst',
    primarySkills: ['Excel', 'Market Research'],
    educationBackground: ['BBA in Marketing'],
    contactEmail: 'a@example.com',
    yearsOfExperience: 2,
    experienceEvidence: 'User-entered' as const
  };
  const merged = mergeCvProfile(current, { fullName: '', targetRole: '', secondarySkills: ['Power BI'] });
  assert.equal(merged.fullName, 'A Person');
  assert.equal(merged.targetRole, 'Strategy Analyst');
  assert.deepEqual(merged.primarySkills, ['Excel', 'Market Research']);
  assert.deepEqual(merged.educationBackground, ['BBA in Marketing']);
  assert.equal(merged.contactEmail, 'a@example.com');
  assert.equal(merged.yearsOfExperience, 2);
  assert.equal(merged.experienceEvidence, 'User-entered');
});

test('CV merge adds new evidence, deduplicates skill aliases by normalized text, and keeps primary skills out of supporting skills', () => {
  const current = { ...DEFAULT_USER_PROFILE, primarySkills: ['Excel'] };
  const merged = mergeCvProfile(current, {
    secondarySkills: [' excel ', 'Power BI', 'Power  BI'],
    educationBackground: ['BBA in Marketing'],
    notableProjects: ['Built a pricing model'],
    shippedProjectsCount: 1,
    yearsOfExperience: 3.5,
    experienceEvidence: 'Date-derived'
  });
  assert.deepEqual(merged.primarySkills, ['Excel']);
  assert.deepEqual(merged.secondarySkills, ['Power BI']);
  assert.deepEqual(merged.educationBackground, ['BBA in Marketing']);
  assert.equal(merged.shippedProjectsCount, 1);
  assert.equal(merged.yearsOfExperience, 3.5);
  assert.equal(merged.experienceEvidence, 'Date-derived');
});


test('CV profile merge keeps the expanded raw-source review window', () => {
  const rawText = 'CV source detail '.repeat(40000);
  const merged = mergeCvProfile({ ...DEFAULT_USER_PROFILE }, { cvRawText: rawText });
  assert.equal(merged.cvRawText?.length, 500000);
});
