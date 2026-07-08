import type { Lead } from "./types";

/**
 * Synthetic inbound leads for Traceview, a fictional product analytics
 * platform. Deliberately messy: typos, vague asks, students, competitors
 * snooping, tire kickers, and a few genuinely hot buyers, because that is
 * what a real inbound queue looks like.
 */
export const SEED_LEADS: Lead[] = [
  {
    id: "L-1001",
    name: "Priya Raghavan",
    email: "p.raghavan@meridianfreight.com",
    company: "Meridian Freight Systems",
    title: "VP of Product",
    companySize: 850,
    source: "demo request",
    message:
      "We're consolidating three analytics tools after an acquisition. Need session-level funnels across two web apps and an embedded driver app. Timeline is this quarter, budget approved. Can we see multi-workspace governance in the demo?",
  },
  {
    id: "L-1002",
    name: "tyler b",
    email: "tbrooks9214@gmail.com",
    company: "n/a",
    title: "student",
    companySize: 1,
    source: "ebook download",
    message: "hi doing a class project on product analytics, is there a free student tier?? thanks",
  },
  {
    id: "L-1003",
    name: "Sofia Lindqvist",
    email: "sofia@arclightgames.io",
    company: "Arclight Games",
    title: "Head of Growth",
    companySize: 45,
    source: "pricing page",
    message:
      "Looked at your pricing, the events-based tiers are confusing tbh. We do ~40M events/mo across two mobile titles. What would that actually cost? Currently on Amplitude, contract up in March.",
  },
  {
    id: "L-1004",
    name: "Marcus Deleon",
    email: "mdeleon@hartwell-insurance.com",
    company: "Hartwell Insurance Group",
    title: "Director of Digital Experience",
    companySize: 2400,
    source: "demo request",
    message:
      "Evaluating analytics vendors for our policyholder portal. Compliance is strict here, need SOC 2 Type II and data residency options. Who else in insurance uses you?",
  },
  {
    id: "L-1005",
    name: "jenna",
    email: "jenna.wu@brightlane.app",
    company: "Brightlane",
    title: "cofounder",
    companySize: 6,
    source: "contact form",
    message:
      "hey! we just launched on product hunt and honeslty flying blind on retention. mixpanel quote was insane. can your starter plan do cohort retention curves? we're tiny but growing 30% mom",
  },
  {
    id: "L-1006",
    name: "Devon Marsh",
    email: "devon.marsh@stackpilot.dev",
    company: "Stackpilot",
    title: "Product Analyst",
    companySize: 120,
    source: "ebook download",
    message:
      "Downloaded the funnel benchmarks report for some internal research. Nice data. Curious how you instrument rage clicks under the hood.",
  },
  {
    id: "L-1007",
    name: "Amara Osei",
    email: "a.osei@velocitybank.co.uk",
    company: "Velocity Bank",
    title: "Chief Product Officer",
    companySize: 3100,
    source: "demo request",
    message:
      "Our exec team wants weekly activation reporting across mobile and web by end of Q3. We have a data team but they're buried. Need something PMs can self-serve. Please include SSO and audit logs in the walkthrough.",
  },
  {
    id: "L-1008",
    name: "Rick Tolliver",
    email: "rick@tollivermedia.net",
    company: "Tolliver Media",
    title: "Owner",
    companySize: 3,
    source: "contact form",
    message: "do you guys do websites? need a new site for my landscaping side business",
  },
  {
    id: "L-1009",
    name: "Ines Ferrer",
    email: "iferrer@nubantech.com",
    company: "Nuban Technologies",
    title: "Senior Product Manager",
    companySize: 380,
    source: "pricing page",
    message:
      "Comparing you against Heap and PostHog for a 2025 rollout. Main question: how does your autocapture handle a React Native app with heavy custom components? Also need to know implementation timeline, we want to go live before our peak season in November.",
  },
  {
    id: "L-1010",
    name: "Greg Halvorsen",
    email: "greg.halvorsen@datawisp-analytics.com",
    company: "Datawisp Analytics",
    title: "Solutions Engineer",
    companySize: 90,
    source: "ebook download",
    message:
      "Interested in how you position session replay alongside funnels. Doing some competitive landscape research for a client deck.",
  },
  {
    id: "L-1011",
    name: "Hana Yoshida",
    email: "h.yoshida@kensingtonhealth.org",
    company: "Kensington Health",
    title: "Product Operations Manager",
    companySize: 5600,
    source: "contact form",
    message:
      "We run a patient scheduling portal. HIPAA is non-negotiable, BAA required. If you support that, I'd like to scope a pilot for our appointments team. What does onboarding look like for a locked-down environment?",
  },
  {
    id: "L-1012",
    name: "Oli Bennett",
    email: "oliver.bennett@crestlinehq.com",
    company: "Crestline",
    title: "Growth Marketing Manager",
    companySize: 210,
    source: "ebook download",
    message:
      "grabbed the ebook, good stuff. we might revisit our analytics setup next year, nothing urgent. keep me on the newsletter i guess",
  },
  {
    id: "L-1013",
    name: "Fatima Al-Rashid",
    email: "fatima@loopcart.io",
    company: "Loopcart",
    title: "CEO",
    companySize: 28,
    source: "demo request",
    message:
      "We're a checkout optimization startup, Series A. Our investors keep asking for activation metrics we can't produce. Need funnels + experiment analysis wired into our stack in weeks, not months. Who do I talk to?",
  },
  {
    id: "L-1014",
    name: "Piotr Nowak",
    email: "pnowak@ferrostal-industries.pl",
    company: "Ferrostal Industries",
    title: "IT Administrator",
    companySize: 1400,
    source: "contact form",
    message:
      "Please to send documentation of self-host option. Our security team not allow cloud analytics tools. Also question about license for 50 users and price in EUR. Thank you and regards.",
  },
  {
    id: "L-1015",
    name: "Casey Brandt",
    email: "cbrandt@umich.edu",
    company: "University of Michigan",
    title: "PhD Candidate",
    companySize: 30000,
    source: "ebook download",
    message:
      "Writing my dissertation on B2B onboarding patterns. Would anyone on your team be open to a 20 minute interview about how customers adopt analytics tooling? Happy to share results.",
  },
  {
    id: "L-1016",
    name: "Nadia Petrova",
    email: "nadia@fernwood.travel",
    company: "Fernwood Travel",
    title: "Head of Digital",
    companySize: 160,
    source: "pricing page",
    message:
      "Hi, checked pricing twice now. We're mid-market, ~15M events monthly, booking funnel is our lifeblood. Two questions: do you do annual discounts, and can we pipe events into BigQuery? If yes on both I want a call this week.",
  },
  {
    id: "L-1017",
    name: "warren",
    email: "warren.hollis@protonmail.com",
    company: "self",
    title: "consultant",
    companySize: 1,
    source: "contact form",
    message: "what api rate limits do you have. also is there white labeling. asking for a client, can't say who",
  },
  {
    id: "L-1018",
    name: "Lucia Moreau",
    email: "l.moreau@banqueceleste.fr",
    company: "Banque Céleste",
    title: "Directrice Produit",
    companySize: 900,
    source: "demo request",
    message:
      "Bonjour, we are moving our retail banking app analytics in-house after GDPR review. Need EU data residency, French language support for the team would be a plus. Procurement window opens in 6 weeks.",
  },
  {
    id: "L-1019",
    name: "Josh Kimble",
    email: "jkimble@perchsoftware.com",
    company: "Perch Software",
    title: "Product Manager",
    companySize: 75,
    source: "ebook download",
    message:
      "The benchmarks in chapter 3 seem off compared to what we see. Are those medians or means? Might cite this internally if the methodology holds up.",
  },
  {
    id: "L-1020",
    name: "Renata Alves",
    email: "renata.alves@saborlogistica.com.br",
    company: "Sabor Logística",
    title: "Diretora de Tecnologia",
    companySize: 640,
    source: "demo request",
    message:
      "We operate food delivery infrastructure in Brazil. Web dashboard + two driver apps, roughly 8M sessions/month. Current tool (homegrown) is unmaintainable. Want a demo focused on mobile SDK stability and offline event queueing. Decision by end of month.",
  },
  {
    id: "L-1021",
    name: "Tom Skerritt",
    email: "tommy_s_1998@yahoo.com",
    company: "?",
    title: "looking for work",
    companySize: 1,
    source: "contact form",
    message: "are you hiring? i saw you raised a series B. i do sales, 2 yrs experience. resume attached (it didnt let me attach)",
  },
  {
    id: "L-1022",
    name: "Dr. Elias Wentworth",
    email: "e.wentworth@clearpath-md.com",
    company: "ClearPath Medical",
    title: "Founder & CMO",
    companySize: 55,
    source: "pricing page",
    message:
      "Telehealth startup, 55 people. Our board wants us off spreadsheets. I don't fully know what we need honestly, activation? retention? Both? Someone technical should probably talk to our eng lead Sam. We do have budget set aside this quarter.",
  },
  {
    id: "L-1023",
    name: "Mikkel Sørensen",
    email: "mikkel@nordvindenergy.dk",
    company: "Nordvind Energy",
    title: "Digital Product Lead",
    companySize: 320,
    source: "ebook download",
    message:
      "Solid ebook. We're launching a customer energy dashboard in Q1 and will need product analytics from day one. Not ready to talk yet, but send over your mobile SDK docs and I'll shortlist you.",
  },
  {
    id: "L-1024",
    name: "April Chen-Dubois",
    email: "april@thimblecraft.shop",
    company: "Thimblecraft",
    title: "E-commerce Manager",
    companySize: 12,
    source: "pricing page",
    message:
      "we sell craft kits online, shopify. i keep hearing we need 'funnel analytics' but your site talks about events and cohorts and honestly im lost?? is this even for stores like us or is it a developer thing",
  },
];
