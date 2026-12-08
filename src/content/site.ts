/**
 * All editable copy for the public event website lives here.
 *
 * Date, time, venue and seat counts come from the database (Admin > Dashboard > Event settings),
 * so they update without a redeploy. Everything else is edited in this file.
 *
 * Anything marked `tentative: true`, or a value of TBA, shows a "to be confirmed" note on the site.
 */

export const TBA = 'To be announced';

export const SITE = {
  org: 'JCI Davao',
  eventName: '79th Induction and Turnover Ceremonies',
  year: 2027,
  yearRoman: 'MMXXVII',
  tagline: 'An evening of oath, honour and fellowship',
  intro:
    'JCI Davao invites you to a formal evening as we induct the 2027 Board of Directors and members, and invest our newest JCI Senators. Join us in celebrating a new year of leadership and service to Davao.',
  /** Dress code, shown as small labels (Men / Women) with the attire under each. */
  attire: [
    { who: 'Men', what: 'Black Suit' },
    { who: 'Women', what: 'Evening Ball Gown' },
  ],
  dressCodeNote: 'Formal attire.',
  arrival: 'Registration and check-in open one hour before the program.',
  contact: {
    email: 'induction@jcidavao.org', // e.g. 'secretariat@jcidavao.org'. Hidden when empty.
    facebook: 'https://www.facebook.com/jcidavao', // full URL. Hidden when empty.
    instagram: 'https://www.instagram.com/jcidavao1948/',
    internationalism: {
      name: 'Miguel Sandino Palileo',
      position: 'VP for Internationalism',
      facebook: 'https://www.facebook.com/share/18y9niVT42/?mibextid=wwXIfr',
      email: 'miguel.palileo@jcidavao.org',
      phone: '09369273608',
    },
  },
};

/** Hospitality details shown to travelling chapters on their invitation link. */
export const TRAVEL = {
  airport: 'Francisco Bangoy International Airport (DVO)',
  welcome: 'Welcome to Davao. We look forward to hosting you.',
  // Shown at the bottom of the travel section, e.g. 'Message our hospitality team at 0917 000 0000.' Hidden when empty.
  contact: '',
  airlines: ['Philippine Airlines', 'PAL Express', 'Cebu Pacific', 'Cebgo', 'AirAsia Philippines', 'Sunlight Air'],
  airports: [
    'Manila (MNL)', 'Clark (CRK)', 'Cebu (CEB)', 'Iloilo (ILO)', 'Bacolod (BCD)', 'Cagayan de Oro (CGY)', 'Zamboanga (ZAM)',
    'General Santos (GES)', 'Puerto Princesa (PPS)', 'Tacloban (TAC)', 'Bohol-Panglao (TAG)', 'Dumaguete (DGT)', 'Kalibo (KLO)',
    'Caticlan (MPH)', 'Legazpi / Bicol (DRP)', 'Laoag (LAO)', 'Butuan (BXU)', 'Siargao (IAO)', 'Cotabato (CBO)',
    'Singapore (SIN)', 'Hong Kong (HKG)', 'Kuala Lumpur (KUL)', 'Seoul Incheon (ICN)', 'Tokyo Narita (NRT)',
  ],
};

/** Official JCI statements. */
export const JCI = {
  mission: 'To provide development opportunities that empower young people to create positive change.',
  vision: 'To be the leading global network of young active citizens.',
  creed: [
    'That faith in God gives meaning and purpose to human life;',
    'That the brotherhood of man transcends the sovereignty of nations;',
    'That economic justice can best be won by free men through free enterprise;',
    'That government should be of laws rather than of men;',
    "That earth's great treasure lies in human personality;",
    'And that service to humanity is the best work of life.',
  ],
};

export const ABOUT = {
  jciDavao:
    'JCI Davao is a Local Organization of JCI Philippines and part of Junior Chamber International, a worldwide community of young active citizens aged 18 to 40. Our members lead projects that develop themselves, their businesses and the communities of Davao.',
  induction:
    'The Induction is the formal start of the JCI year. The incoming President and Board of Directors take their oath of office, new members are welcomed into the organization, and the gavel is passed to a new generation of leaders.',
  senate:
    'JCI Senatorship is the highest honour JCI confers. It recognizes members for outstanding service to the organization and is awarded for life. The Senate Investiture welcomes our newest Senators into the JCI Senate.',
};

/** The four JCI Areas of Opportunity. Used on Home. */
export const AREAS = [
  { title: 'Individual', text: 'Training and leadership development that help members grow into confident, capable leaders.' },
  { title: 'Community', text: 'Sustainable projects that answer real needs in Davao and create lasting, positive change.' },
  { title: 'Business', text: 'Entrepreneurship, networking and skills that help young professionals and business owners thrive.' },
  { title: 'International', text: 'Connections with chapters across the Philippines and over 100 countries in the JCI network.' },
];

export interface SiteEvent { title: string; date: string; place?: string; text: string; status: 'past' | 'upcoming' | 'featured'; link?: string }
/** JCI Davao events summarized on Home. Add or edit freely. */
export const EVENTS: SiteEvent[] = [
  {
    title: '79th Induction and Turnover Ceremonies', date: TBA, status: 'featured', link: '/event',
    text: 'The formal oath-taking of the 2027 Board of Directors and the investiture of new JCI Senators.',
  },
  {
    title: 'Avengers: Doomsday Block Screening for a Cause', date: 'December 19, 2026', place: 'NCCC Buhangin Cinema', status: 'upcoming',
    text: 'A fundraising block screening that brought members, families and friends together for a good cause.',
  },
  { title: 'More 2027 projects', date: 'Coming soon', status: 'upcoming', text: 'The 2027 calendar of community, business and training projects will be announced by the incoming Board.' },
];

export interface ProgramItem { time: string; title: string; text?: string }
export interface ProgramPart { part: string; title: string; items: ProgramItem[] }
/** Program flow. Tentative until the organizing committee confirms it. */
/** Set `announced: true` to show the program; until then the Program page shows "To be announced". */
export const PROGRAM: { announced: boolean; tentative: boolean; parts: ProgramPart[] } = {
  announced: false,
  tentative: true,
  parts: [
    {
      part: 'Part I', title: 'Arrival',
      items: [
        { time: TBA, title: 'Registration and QR check-in', text: 'Present your QR ticket at the registration desk.' },
        { time: TBA, title: 'Cocktails and fellowship' },
      ],
    },
    {
      part: 'Part II', title: 'The Ceremony',
      items: [
        { time: TBA, title: 'Processional and entrance of colors' },
        { time: TBA, title: 'Invocation' },
        { time: TBA, title: 'Philippine National Anthem' },
        { time: TBA, title: 'Recitation of the JCI Creed' },
        { time: TBA, title: 'Welcome remarks' },
        { time: TBA, title: 'Senate Investiture', text: 'Investiture of the newest JCI Senators.' },
        { time: TBA, title: 'Induction of New Members' },
        { time: TBA, title: 'Oath of Office of the 2027 Board of Directors' },
        { time: TBA, title: 'Passing of the Gavel' },
        { time: TBA, title: 'Inaugural address of the 2027 President' },
        { time: TBA, title: 'Keynote address' },
      ],
    },
    {
      part: 'Part III', title: 'The Celebration',
      items: [
        { time: TBA, title: 'Dinner' },
        { time: TBA, title: 'Acknowledgements and closing remarks' },
        { time: TBA, title: 'Fellowship night' },
      ],
    },
  ],
};

export type BoardGroup = 'president' | 'officers' | 'vps' | 'appointed';
export interface BoardMember { position: string; name: string; photo?: string; group: BoardGroup }
/**
 * 2027 Board of Directors. Replace names when announced.
 * Photos: put portrait images (4:5) in /public/board/ and set photo: '/board/firstname-lastname.jpg'.
 */
export const BOARD: { tentative: boolean; members: BoardMember[] } = {
  tentative: true,
  members: [
    { position: 'President', name: TBA, group: 'president' },
    { position: 'President-Elect', name: TBA, group: 'officers' },
    { position: 'Secretary General', name: TBA, group: 'officers' },
    { position: 'Treasurer', name: TBA, group: 'officers' },
    { position: 'Vice President for Individual Development', name: TBA, group: 'vps' },
    { position: 'Vice President for Business Opportunities', name: TBA, group: 'vps' },
    { position: 'Vice President for Internationalism', name: TBA, group: 'vps' },
    { position: 'Vice President for Community Development', name: TBA, group: 'vps' },
    { position: 'Local Skills Development Director', name: TBA, group: 'appointed' },
    { position: 'Public Relations Officer', name: TBA, group: 'appointed' },
    { position: 'General Legal Counsel', name: TBA, group: 'appointed' },
  ],
};

export interface QuillArticle { title: string; kind: string; excerpt: string; date?: string; author?: string; url?: string; cover?: string }
/** The Quill, the publication of JCI Davao. Articles without a url show as "Coming soon". */
export const QUILL: { about: string; featured: QuillArticle; articles: QuillArticle[] } = {
  about:
    'The Quill is the official publication of JCI Davao: stories of our members, our projects and the people of Davao we serve.',
  featured: {
    title: 'The Induction Issue', kind: 'Special edition',
    excerpt: 'Our special edition for the 79th Induction and Turnover Ceremonies: the incoming Board, our new Senators, and the year ahead.',
  },
  articles: [
    { title: 'A Message from the 2027 President', kind: 'Message', excerpt: 'The vision and priorities for the 2027 JCI year.' },
    { title: 'Meet the 2027 Board of Directors', kind: 'Feature', excerpt: 'The leaders taking their oath of office this year.' },
    { title: 'Our Newest JCI Senators', kind: 'Honours', excerpt: 'The members invested into the JCI Senate, and the service behind the honour.' },
    { title: 'The Year in Review', kind: 'Report', excerpt: 'Looking back on the projects and people that defined the past JCI year.' },
  ],
};

export interface Faq { q: string; a: string }
export const FAQS: Faq[] = [
  { q: 'How do I register?', a: 'Most guests register through an invitation link shared by their Local Organization or contact person. Each attendee fills in their own details. If the public RSVP is open, you can also register on the RSVP page.' },
  { q: 'When do I get my ticket?', a: 'Our team reviews every RSVP. Once approved, your QR code ticket is emailed to you. Please check your spam folder too.' },
  { q: 'Can I register for someone else?', a: 'Each attendee needs their own RSVP with their own email, because each QR ticket admits one person.' },
  { q: 'What do I bring on the day?', a: 'Your QR ticket, on your phone or printed. It is scanned once at registration.' },
  { q: 'Is there a fee?', a: 'No payment is collected through this website.' },
];
