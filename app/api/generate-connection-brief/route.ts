import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { ConnectionAction, LinkedInConnection } from '@/lib/types';
import { normalizeGroundingMetadata } from '@/lib/grounding';

export const runtime = 'nodejs';
export const maxDuration = 30;

const ACTIONS: ConnectionAction[] = ['Investigate', 'Project Proposal', 'Pitch Solution', 'Podcast', 'Contact Warmly'];
const GEMINI_MODEL = 'gemini-3.8-flash';
const safe = (value: unknown, max = 1800) => String(value || '').trim().slice(0, max);

function fallback(action: ConnectionAction, person: Partial<LinkedInConnection>): string {
  const name = safe(person.name, 100) || '[Name]';
  const role = safe(person.role, 160) || '[Role to verify]';
  const company = safe(person.company, 120) || '[Company]';
  const headline = safe(person.headline, 300) || '[Add a verified public profile detail]';
  const notes = safe(person.notes, 500) || '[Add a genuine point of shared context or a verified company priority]';
  const common = `PERSON / ORGANIZATION\n${name} · ${role} · ${company}\n\nKNOWN CONTEXT\n${headline}\n${notes}\n\nEVIDENCE RULE\nThe profile record does not establish current priorities, budget, pain points, influence, or willingness to engage. Verify those before making claims.`;
  switch (action) {
    case 'Investigate':
      return `INVESTIGATION BRIEF\n${common}\n\nRESEARCH CHECKLIST\n1. Confirm the person's current title, tenure, and remit from a current public source.\n2. Review recent public posts, interviews, talks, publications, and projects. Record dates and links.\n3. Identify one company priority supported by an official announcement, report, or first-party source.\n4. Map the person's likely decision area only from evidence; do not assume budget or decision authority.\n5. Note one credible point of relevance and one reason not to contact yet.\n\nOUTPUT TO COMPLETE\n• Verified current role / source: [link]\n• Recent work / source / date: [link]\n• Company priority / source / date: [link]\n• Evidence-backed overlap: [one sentence]\n• Open question: [one question]`;
    case 'Project Proposal':
      return `PROJECT PROPOSAL STARTER\n${common}\n\nWORKING OPPORTUNITY (HYPOTHESIS, NOT A FACT)\nA small, low-risk pilot could be proposed only after a verified company priority or operational gap is identified.\n\nPROPOSED PILOT\n• Problem to validate: [describe the observed issue and attach evidence]\n• Target outcome: [measurable result agreed with the company]\n• Scope: one team, one process, or one clearly bounded use case\n• Deliverables: baseline assessment, pilot implementation, results summary, recommendation\n• Duration: [agree after scope discovery]\n• Success measures: baseline vs. after-pilot metric, adoption, time/cost/quality impact\n\nDISCOVERY QUESTIONS\n1. Is this priority currently important to the team?\n2. What does the current process or solution look like?\n3. Which measurable result would justify a pilot?\n4. Who needs to approve or participate?\n\nNEXT STEP\nAsk for a short discovery conversation before sending a detailed proposal.`;
    case 'Pitch Solution':
      return `SOLUTION PITCH BRIEF\n${common}\n\nDO NOT ASSUME A PAIN POINT\nStart with a verified problem statement from the person's public work or from a conversation. If none is available, lead with a question rather than a product claim.\n\nPITCH STRUCTURE\n1. Context: [specific verified company or role priority]\n2. Problem: [validated friction, with source or customer evidence]\n3. Proposed solution: [one-sentence solution tied to that problem]\n4. Proof: [relevant case study, demo, or measurable result you can substantiate]\n5. Ask: [10–15 minute conversation or permission to share a one-page concept]\n\nDRAFT OPENING\nHi ${name}, I noticed your work as ${role} at ${company}. I am exploring how teams approach [verified priority]. Is [specific issue] something your team is currently looking at, or am I off the mark?\n\nVALIDATE BEFORE SENDING\nReplace every bracketed phrase with a verified fact. Do not claim the company has a problem until it confirms it.`;
    case 'Podcast':
      return `PODCAST CONCEPT BRIEF\n${common}\n\nWORKING EPISODE ANGLE\n“Inside the work of ${role}: decisions, trade-offs, and lessons behind [verified area of expertise]”. The angle must be refined after reviewing recent public work.\n\nCONVERSATION PROMPTS\n1. What problem or question is taking most of your attention in this field right now?\n2. Which assumption in the industry do you think deserves a rethink?\n3. What practical decision or trade-off shaped your recent work?\n4. What should an early-career professional understand about this field?\n5. What would you recommend listeners read, build, or test next?\n\nINVITATION DRAFT\nHi ${name}, I am developing a conversation series about practical decisions and lessons in [topic]. Your work as ${role} at ${company} looks relevant to the angle I am validating. Would you be open to a short conversation about whether this topic would be worthwhile?\n\nPREP BEFORE INVITING\nVerify a specific article, talk, project, or public contribution to personalize the invitation. Do not imply familiarity that does not exist.`;
    case 'Contact Warmly':
      return `WARM CONTACT DRAFT\n${common}\n\nLINKEDIN CONNECTION NOTE\nHi ${name}, I came across your profile while learning more about ${company} and the work around [specific verified topic]. I would be glad to connect and follow your perspective.\n\nAFTER ACCEPTANCE\nThanks for connecting, ${name}. I am particularly interested in [specific topic]. Is there one public resource or perspective you would recommend to someone learning about this area?\n\nPERSONALIZATION CHECK\nReplace the bracketed topic with a real public post, project, shared event, or professional interest. Do not invent a mutual connection or shared history.`;
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = body?.action as ConnectionAction;
    if (!ACTIONS.includes(action)) return NextResponse.json({ error: 'Choose a supported connection action.' }, { status: 400 });
    const person = body?.person || {};
    const payload: Partial<LinkedInConnection> = {
      name: safe(person.name, 100), role: safe(person.role, 160), company: safe(person.company, 120),
      industry: person.industry, headline: safe(person.headline, 400), notes: safe(person.notes, 1000),
      // The source URL is intentionally excluded from the model prompt; it is not needed to draft the action brief.
    };
    if (!payload.name || !payload.company) return NextResponse.json({ error: 'Person name and company are required.' }, { status: 400 });
    const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!key) return NextResponse.json({ content: fallback(action, payload), source: 'Evidence-safe structured brief (AI key not configured)', generatedAt: new Date().toISOString() });
    const ai = new GoogleGenAI({ apiKey: key });
    const prompt = `Create a concise, useful action brief for this LinkedIn contact.\n\nACTION: ${action}\nCONTACT DATA (only verified data supplied by the user or fetched as public page metadata):\n${JSON.stringify(payload)}\n\nRules:\n- Use Google Search to find current, publicly available professional information relevant to the person and action.\n- Prefer first-party company pages, official publications, credible interviews, conference pages, and the person's own public professional posts.\n- Distinguish sourced facts from inference. Include dates and source names/URLs in the brief; state when you cannot verify something.\n- Do not infer private/personal attributes, private contact details, sensitive traits, or confidential company information.\n- Do not invent facts about projects, achievements, company priorities, mutual connections, or company pain points.\n- Label hypotheses as hypotheses and unknowns as [VERIFY] placeholders.\n- Tailor the structure to the action.\n- For a message, write a brief, respectful draft and avoid fake familiarity.\n- Include a concrete next step and a short verification checklist.\n- Plain text, headings, maximum 650 words.`;
    try {
      const result = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: { tools: [{ googleSearch: {} }] }
      });
      const content = result.text?.trim();
      const candidate = result.candidates?.[0] as unknown as { groundingMetadata?: unknown } | undefined;
      const grounding = normalizeGroundingMetadata(candidate?.groundingMetadata);
      if (content) return NextResponse.json({
        content,
        source: grounding.sources.length ? 'Gemini 3.8 Flash · Google Search grounded' : 'AI-generated · Gemini 3.8 Flash (no search sources returned)',
        groundingSources: grounding.sources,
        searchQueries: grounding.queries,
        searchSuggestionsHtml: grounding.searchSuggestionsHtml,
        generatedAt: new Date().toISOString()
      });
    } catch { /* use an explicit evidence-safe starter below */ }
    return NextResponse.json({ content: fallback(action, payload), source: 'Evidence-safe structured starter (AI request failed)', generatedAt: new Date().toISOString() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not create the action brief.' }, { status: 500 });
  }
}
