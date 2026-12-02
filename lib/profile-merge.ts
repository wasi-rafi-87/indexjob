import { UserProfileAssessment } from './types';

const clean = (value: string) => value.trim();
const key = (value: string) => clean(value).toLocaleLowerCase().replace(/\s+/g, ' ');

function mergeUnique(existing: string[] = [], incoming: string[] = []): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const value of [...existing, ...incoming]) {
    const trimmed = clean(value || '');
    const normalized = key(trimmed);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    merged.push(trimmed);
  }
  return merged;
}

/** Merge extracted CV facts without allowing an incomplete document to erase user-confirmed profile data. */
export function mergeCvProfile(
  current: UserProfileAssessment,
  partial: Partial<UserProfileAssessment>
): UserProfileAssessment {
  const primarySkills = mergeUnique(current.primarySkills, partial.primarySkills);
  const primaryKeys = new Set(primarySkills.map(key));
  const secondarySkills = mergeUnique(current.secondarySkills, partial.secondarySkills)
    .filter(skill => !primaryKeys.has(key(skill)));

  const parsedExperienceIsUsable = Boolean(
    partial.experienceEvidence && partial.experienceEvidence !== 'Not stated' &&
    typeof partial.yearsOfExperience === 'number' && Number.isFinite(partial.yearsOfExperience)
  );

  return {
    ...current,
    ...partial,
    fullName: clean(partial.fullName || '') || current.fullName,
    targetRole: clean(partial.targetRole || '') || current.targetRole,
    educationBackground: mergeUnique(current.educationBackground, partial.educationBackground),
    primarySkills,
    secondarySkills,
    notableProjects: mergeUnique(current.notableProjects, partial.notableProjects),
    achievements: mergeUnique(current.achievements, partial.achievements),
    certifications: mergeUnique(current.certifications, partial.certifications),
    awards: mergeUnique(current.awards, partial.awards),
    publications: mergeUnique(current.publications, partial.publications),
    volunteering: mergeUnique(current.volunteering, partial.volunteering),
    training: mergeUnique(current.training, partial.training),
    interests: mergeUnique(current.interests, partial.interests),
    additionalInformation: mergeUnique(current.additionalInformation, partial.additionalInformation),
    tools: mergeUnique(current.tools, partial.tools),
    languages: mergeUnique(current.languages, partial.languages),
    languageProficiency: [...(current.languageProficiency || []), ...(partial.languageProficiency || [])].reduce((all, item) => {
      const existing = all.findIndex(other => other.language.trim().toLowerCase() === item.language.trim().toLowerCase());
      if (existing < 0) all.push(item);
      else if (all[existing].evidence === 'CV-listed' && item.evidence !== 'CV-listed') all[existing] = { ...all[existing], ...item };
      else if (all[existing].evidence === item.evidence) all[existing] = { ...all[existing], ...item };
      return all;
    }, [] as NonNullable<UserProfileAssessment['languageProficiency']>),
    cvAttachments: [...(current.cvAttachments || []), ...(partial.cvAttachments || [])].filter((item, index, all) => all.findIndex(other => other.id === item.id || other.storageRef === item.storageRef) === index),
    otherLinks: mergeUnique(current.otherLinks, partial.otherLinks),
    skillRecords: [...(current.skillRecords || []), ...(partial.skillRecords || [])].reduce((all, item) => {
      const key = item.name.trim().toLowerCase();
      const existing = all.findIndex(other => other.name.trim().toLowerCase() === key);
      if (existing < 0) all.push(item);
      else if (all[existing].evidenceBasis === 'CV-listed' && item.evidenceBasis !== 'CV-listed') all[existing] = { ...all[existing], ...item };
      return all;
    }, [] as NonNullable<UserProfileAssessment['skillRecords']>),
    cvAdditionalSections: [...(current.cvAdditionalSections || []), ...(partial.cvAdditionalSections || [])].reduce((all, item) => {
      const existing = all.findIndex(other => other.heading.toLowerCase() === item.heading.toLowerCase());
      if (existing < 0) all.push(item);
      else if (item.content.length > all[existing].content.length) all[existing] = item;
      return all;
    }, [] as NonNullable<UserProfileAssessment['cvAdditionalSections']>),
    jobClarifications: current.jobClarifications || [],
    cvRawText: [current.cvRawText, partial.cvRawText].filter((value, index, all) => Boolean(value) && all.indexOf(value) === index).join('\n\n--- Additional CV source ---\n\n').slice(0, 500000) || undefined,
    cvFileName: mergeUnique(current.cvFileName ? [current.cvFileName] : [], partial.cvFileName ? [partial.cvFileName] : []).join(' + '),
    gpa: current.gpa !== undefined ? current.gpa : partial.gpa,
    gpaScale: current.gpaScale || partial.gpaScale,
    portfolioUrl: partial.portfolioUrl || current.portfolioUrl,
    industryExperience: mergeUnique(current.industryExperience, partial.industryExperience),
    preferredIndustries: mergeUnique(current.preferredIndustries, partial.preferredIndustries),
    preferredLocations: mergeUnique(current.preferredLocations, partial.preferredLocations),
    excludedRoleKeywords: mergeUnique(current.excludedRoleKeywords, partial.excludedRoleKeywords),
    workAuthorizationCountries: mergeUnique(current.workAuthorizationCountries, partial.workAuthorizationCountries),
    workHistory: [...(current.workHistory || []), ...(partial.workHistory || [])].filter((entry, index, all) => all.findIndex(other => key(`${other.role}|${other.employer || ''}|${other.dateRange || ''}`) === key(`${entry.role}|${entry.employer || ''}|${entry.dateRange || ''}`)) === index),
    shippedProjectsCount: Math.max(
      current.shippedProjectsCount || 0,
      partial.shippedProjectsCount || 0,
      partial.notableProjects?.length || 0
    ),
    yearsOfExperience: current.experienceEvidence === 'User-entered' ? current.yearsOfExperience : parsedExperienceIsUsable ? partial.yearsOfExperience as number : current.yearsOfExperience,
    experienceEvidence: current.experienceEvidence === 'User-entered' ? current.experienceEvidence : parsedExperienceIsUsable ? partial.experienceEvidence : current.experienceEvidence,
    currentSeniority: partial.currentSeniority && partial.currentSeniority !== 'Not specified'
      ? partial.currentSeniority : current.currentSeniority,
    workExperience: mergeUnique(current.workExperience ? [current.workExperience] : [], partial.workExperience ? [partial.workExperience] : []).join('\n\n--- Additional CV work history ---\n\n') || undefined,
    cvSummary: clean(partial.cvSummary || '') || current.cvSummary,
    contactEmail: clean(partial.contactEmail || '') || current.contactEmail,
    contactPhone: clean(partial.contactPhone || '') || current.contactPhone,
    linkedinUrl: clean(partial.linkedinUrl || '') || current.linkedinUrl,
    profileLocation: clean(partial.profileLocation || '') || current.profileLocation,
    workAuthorizationDetails: clean(partial.workAuthorizationDetails || '') || current.workAuthorizationDetails,
    relocationPreference: partial.relocationPreference && partial.relocationPreference !== 'Not specified' ? partial.relocationPreference : current.relocationPreference,
    customFields: [...(current.customFields || []), ...(partial.customFields || [])].filter((field, index, all) => all.findIndex(other => other.id === field.id) === index)
  };
}
