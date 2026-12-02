import test from 'node:test';
import assert from 'node:assert/strict';
import { selectCvProfileSections, CvImportSelection } from './cv-import-groups';

const all: CvImportSelection = {
  identity: true, education: true, skills: true, work: true, projects: true,
  achievements: true, certifications: true, languages: true, summary: true,
  awards: true, publications: true, volunteering: true, training: true,
  interests: true, additional: true, sourceText: true
};

test('CV language review imports both normalized languages and proficiency evidence', () => {
  const source = {
    languages: ['Bengali', 'English'],
    languageProficiency: [
      { language: 'Bengali', level: 'Native' as const, evidence: 'CV-listed' as const },
      { language: 'English', level: 'Professional' as const, evidence: 'CV-listed' as const, cefrLevel: 'C1' as const }
    ]
  };
  const selected = selectCvProfileSections(source, all);
  assert.deepEqual(selected.languages, source.languages);
  assert.deepEqual(selected.languageProficiency, source.languageProficiency);
});

test('disabling the language group excludes both language fields without affecting other sections', () => {
  const source = { languages: ['English'], languageProficiency: [{ language: 'English', level: 'Professional' as const, evidence: 'CV-listed' as const }], educationBackground: ['BBA'] };
  const selected = selectCvProfileSections(source, { ...all, languages: false });
  assert.equal(selected.languages, undefined);
  assert.equal(selected.languageProficiency, undefined);
  assert.deepEqual(selected.educationBackground, ['BBA']);
});

test('each reviewed section maps to its own typed profile destination', () => {
  const source = {
    fullName: 'Example Candidate', educationBackground: ['BBA'], secondarySkills: ['Excel'],
    workHistory: [{ role: 'Analyst', employer: 'Example Co', dates: '2023-2024', description: 'Research' }],
    notableProjects: ['Market study'], achievements: ['Improved a workflow'], certifications: ['Excel certificate'],
    awards: ['Debate award'], publications: ['Research note'], volunteering: ['Volunteer mentor'],
    training: ['Financial modelling'], interests: ['Strategy'], additionalInformation: ['References available'],
    cvAdditionalSections: [{ heading: 'Leadership', content: 'Led a student team', entries: ['Led a student team'] }],
    cvRawText: 'Original text', cvAttachments: []
  };
  const selected = selectCvProfileSections(source, all);
  for (const key of Object.keys(source) as Array<keyof typeof source>) assert.ok(key in selected, `${key} should be imported`);
});
