import { UserProfileAssessment } from './types';

/** Explicit, auditable mapping from the CV review toggles to profile destinations. */
export const CV_IMPORT_GROUPS = {
  identity: ['fullName', 'contactEmail', 'contactPhone', 'linkedinUrl', 'profileLocation', 'portfolioUrl', 'otherLinks'],
  education: ['educationBackground', 'gpa', 'gpaScale'],
  skills: ['primarySkills', 'secondarySkills', 'tools', 'skillRecords'],
  work: ['yearsOfExperience', 'experienceEvidence', 'currentSeniority', 'workExperience', 'workHistory'],
  projects: ['notableProjects', 'shippedProjectsCount'],
  achievements: ['achievements'],
  certifications: ['certifications'],
  languages: ['languages', 'languageProficiency'],
  summary: ['cvSummary', 'cvFileName'],
  awards: ['awards'],
  publications: ['publications'],
  volunteering: ['volunteering'],
  training: ['training'],
  interests: ['interests'],
  additional: ['additionalInformation', 'cvAdditionalSections'],
  sourceText: ['cvRawText', 'cvAttachments']
} as const satisfies Record<string, readonly (keyof UserProfileAssessment)[]>;

export type CvImportGroup = keyof typeof CV_IMPORT_GROUPS;
export type CvImportSelection = Record<CvImportGroup, boolean>;

/**
 * Copies only the profile fields belonging to selected review groups.
 * Keeping this pure makes it testable and prevents preview toggles from silently
 * omitting fields such as CEFR/language proficiency during import.
 */
export function selectCvProfileSections(
  source: Partial<UserProfileAssessment>,
  selected: CvImportSelection
): Partial<UserProfileAssessment> {
  const result: Partial<UserProfileAssessment> = {};
  (Object.keys(CV_IMPORT_GROUPS) as CvImportGroup[]).forEach(group => {
    if (!selected[group]) return;
    CV_IMPORT_GROUPS[group].forEach(key => {
      const value = source[key];
      if (value !== undefined && value !== null && value !== '') {
        (result as Record<string, unknown>)[key] = value;
      }
    });
  });
  return result;
}
