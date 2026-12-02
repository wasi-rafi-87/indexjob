import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractLinkedInProfileUrl,
  extractLinkedInProfileUrlFromClipboard,
  isPublicLinkedInProfileUrl,
  parseLinkedInProfileContent
} from './linkedin-utils';

test('LinkedIn URL utility accepts copied public links and strips query tracking', () => {
  assert.equal(extractLinkedInProfileUrl('https://www.linkedin.com/in/sample-person/?trk=abc'), 'https://www.linkedin.com/in/sample-person');
  assert.equal(extractLinkedInProfileUrl('linkedin.com/in/sample-person/'), 'https://www.linkedin.com/in/sample-person');
  assert.equal(extractLinkedInProfileUrl('Profile: https://www.linkedin.com/in/sample-person?miniProfileUrn=abc'), 'https://www.linkedin.com/in/sample-person');
});

test('LinkedIn URL utility accepts Sales Navigator lead URLs from saved collections', () => {
  assert.equal(extractLinkedInProfileUrl('https://www.linkedin.com/sales/lead/ACwAAABcDeF12345,NAME_SEARCH,abc?trk=some-tracker'), 'https://www.linkedin.com/sales/lead/ACwAAABcDeF12345,NAME_SEARCH,abc');
  assert.equal(extractLinkedInProfileUrl('www.linkedin.com/sales/lead/ACwAAABcDeF12345'), 'https://www.linkedin.com/sales/lead/ACwAAABcDeF12345');
  assert.equal(isPublicLinkedInProfileUrl('https://www.linkedin.com/sales/lead/ACwAAABcDeF12345'), false);
  assert.equal(isPublicLinkedInProfileUrl('https://www.linkedin.com/in/sample-person'), true);
});

test('LinkedIn URL utility extracts canonical links from saved HTML and InternetShortcut text', () => {
  const html = '<link rel="canonical" href="https://www.linkedin.com/in/sample-person/?originalSubdomain=bd">';
  assert.equal(extractLinkedInProfileUrl(html), 'https://www.linkedin.com/in/sample-person');
  assert.equal(extractLinkedInProfileUrl('[InternetShortcut]\nURL=https://linkedin.com/in/sample-person'), 'https://www.linkedin.com/in/sample-person');
});

test('LinkedIn paste helper reads plain text, browser URI lists and rich HTML clipboard payloads', () => {
  assert.equal(extractLinkedInProfileUrlFromClipboard({ text: 'https://www.linkedin.com/in/plain-person/' }), 'https://www.linkedin.com/in/plain-person');
  assert.equal(extractLinkedInProfileUrlFromClipboard({ uriList: 'https://www.linkedin.com/in/uri-person\r\n' }), 'https://www.linkedin.com/in/uri-person');
  assert.equal(extractLinkedInProfileUrlFromClipboard({ html: '<a href="https://www.linkedin.com/in/html-person/?trk=copy">Open profile</a>' }), 'https://www.linkedin.com/in/html-person');
});

test('LinkedIn profile text parser extracts name, role and company from a copied profile', () => {
  const parsed = parseLinkedInProfileContent(`Jane Doe\n2nd degree connection\nBusiness Development Manager at Acme Technologies\nDhaka, Bangladesh\n500+ connections\nMessage`);
  assert.equal(parsed.name, 'Jane Doe');
  assert.equal(parsed.role, 'Business Development Manager');
  assert.equal(parsed.company, 'Acme Technologies');
  assert.match(parsed.headline, /Business Development Manager/);
});

test('LinkedIn collection HTML parser reads Sales Navigator links and visible card content', () => {
  const parsed = parseLinkedInProfileContent('', '<a href="https://www.linkedin.com/sales/lead/ACwAAAB12345">Open lead</a><div>Samira Rahman</div><div>Senior Strategy Consultant at Example Advisory</div>');
  assert.equal(parsed.profileUrl, 'https://www.linkedin.com/sales/lead/ACwAAAB12345');
  assert.equal(parsed.name, 'Samira Rahman');
  assert.equal(parsed.role, 'Senior Strategy Consultant');
  assert.equal(parsed.company, 'Example Advisory');
});


test('LinkedIn profile parser resolves role and adjacent company when clipboard uses separate lines', () => {
  const parsed = parseLinkedInProfileContent(`Avery Rahman\nCommercial Strategy Director\nNorthstar Advisory\nDhaka, Bangladesh\n500+ connections`);
  assert.equal(parsed.name, 'Avery Rahman');
  assert.equal(parsed.role, 'Commercial Strategy Director');
  assert.equal(parsed.company, 'Northstar Advisory');
});

test('LinkedIn URL utility rejects company pages, login paths, insecure URLs and unrelated hosts', () => {
  assert.equal(extractLinkedInProfileUrl('https://www.linkedin.com/company/example'), null);
  assert.equal(extractLinkedInProfileUrl('https://www.linkedin.com/in/login'), null);
  assert.equal(extractLinkedInProfileUrl('http://www.linkedin.com/in/person'), null);
  assert.equal(extractLinkedInProfileUrl('https://linkedin.example/in/person'), null);
});


test('LinkedIn URL utility retains legacy public profile URL shapes without treating them as company pages', () => {
  assert.equal(extractLinkedInProfileUrl('https://www.linkedin.com/pub/jane-doe/12/345/678'), 'https://www.linkedin.com/pub/jane-doe/12/345/678');
  assert.equal(extractLinkedInProfileUrl('https://www.linkedin.com/profile/view?id=123456'), 'https://www.linkedin.com/profile/view?id=123456');
  assert.equal(isPublicLinkedInProfileUrl('https://www.linkedin.com/pub/jane-doe/12/345/678'), true);
  assert.equal(isPublicLinkedInProfileUrl('https://www.linkedin.com/profile/view?id=123456'), false);
});

test('LinkedIn profile HTML paste picks a licdn profile image without trusting unrelated remote images', () => {
  const parsed = parseLinkedInProfileContent('Jane Doe\nProduct Manager at Example Co', '<img src="https://media.licdn.com/dms/image/v2/example/profile-displayphoto-shrink_200_200/abc">');
  assert.equal(parsed.profileImageUrl, 'https://media.licdn.com/dms/image/v2/example/profile-displayphoto-shrink_200_200/abc');
  const unrelated = parseLinkedInProfileContent('Jane Doe', '<img src="https://evil.example/picture.jpg">');
  assert.equal(unrelated.profileImageUrl, null);
});
