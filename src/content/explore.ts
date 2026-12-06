/**
 * Explore Davao: visitor guide content (accommodations, destinations, and future experiences).
 *
 * Kept separate from the page so listings can be added or corrected without touching components.
 * - Do not add nightly rates: they change by date, room type and host.
 * - Only fill in `hours` / `admission` once confirmed with the destination, and update `lastVerified`.
 * - Photos: put files in /public/explore/ and credit them in `image.credit` (required for Creative Commons photos).
 */

export const EXPLORE_LAST_UPDATED = '2026-12-06';

export interface PhotoCredit { author: string; license: string; licenseUrl: string; source: string }
export interface ListingImage {
  src: string;
  /** Optional larger/smaller versions for responsive loading, e.g. "/explore/a-960.webp 960w, /explore/a-1920.webp 1920w". */
  srcSet?: string;
  alt: string;
  credit?: PhotoCredit;
}

/** External link kinds. The card picks its main button from these in priority order (see AccommodationCard). */
export type LinkKind = 'booking' | 'contact' | 'website' | 'booking-search' | 'airbnb' | 'airbnb-search' | 'developer';
export interface ListingLink { kind: LinkKind; url: string; label?: string }
export interface Phone { number: string; label?: string }

export type AccommodationCategory = 'hotel' | 'condo';
export const ACCOMMODATION_CATEGORIES: Record<AccommodationCategory, { label: string; short: string }> = {
  hotel: { label: 'Hotels', short: 'Hotel' },
  condo: { label: 'Airbnb / Condominium', short: 'Airbnb / Condo' },
};

export interface Accommodation {
  id: string;
  name: string;
  category: AccommodationCategory;
  description: string;
  address: string;
  /** Short area name used in search and on the card, e.g. "Matina · Ecoland". */
  area: string;
  amenities: string[];
  phones: Phone[];
  email?: string;
  links: ListingLink[];
  mapsUrl: string;
  image?: ListingImage;
  /** Date (YYYY-MM-DD) these details were last checked. */
  lastVerified: string;
}

export const CONDO_NOTE =
  'Accommodation availability, pricing, amenities, and guest access policies vary by individual unit and host. Please verify details before booking.';

export const ACCOMMODATION_DISCLAIMER =
  'Accommodation information is provided as a convenience to visitors attending the JCI Davao Induction. Rates, availability, amenities, and booking conditions are subject to change. Please contact the respective establishments or hosts directly to confirm details. JCI Davao does not operate or guarantee these accommodations.';

export const ACCOMMODATIONS: Accommodation[] = [
  // ---------- Hotels ----------
  {
    id: 'hotel101-davao',
    name: 'Hotel101-Davao',
    category: 'hotel',
    description: 'A modern 519-room hotel conveniently located near SM City Davao, suitable for business travelers, families, and groups.',
    address: 'Eco West Drive, Bucana 76-A, Matina, Ecoland, Davao City, Philippines',
    area: 'Matina · Ecoland',
    amenities: ['Swimming pool', 'Fitness gym', 'HBNB Kitchen (all-day dining)', 'Function and conference rooms', 'Wi-Fi', 'Parking'],
    phones: [{ number: '+63 917 305 8111' }],
    email: 'davao@hotel101.com.ph',
    links: [
      { kind: 'booking', url: 'https://www.booking.com/hotel/ph/hotel101-davao.en-gb.html' },
      { kind: 'website', url: 'https://hotel101.com.ph/' },
    ],
    image: { src: '/explore/hotel101.png', alt: 'Hotel101-Davao' },
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Hotel101+Davao',
    lastVerified: '2026-12-06',
  },
  {
    id: 'rogen-inn',
    name: 'Rogen Inn',
    category: 'hotel',
    description: 'A centrally located hotel with convenient access to downtown establishments, restaurants, and city attractions.',
    address: 'Mt. Apo Street corner Lopez Jaena Street, Barangay 7-A, Poblacion, Davao City, Philippines',
    area: 'Poblacion · Downtown',
    amenities: ['Air-conditioned rooms', 'Restaurant and dining options', 'Wi-Fi', 'Meeting and conference facilities', 'Front desk assistance'],
    phones: [{ number: '(082) 227-6436' }],
    links: [{ kind: 'booking-search', url: 'https://www.google.com/search?q=Rogen+Inn+Davao+booking' }],
    image: { src: '/explore/Rogen-inn.png', alt: 'Rogen Inn' },
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Rogen+Inn+Davao',
    lastVerified: '2026-12-06',
  },
  {
    id: 'casa-leticia-boutique',
    name: 'Casa Leticia Boutique Hotel',
    category: 'hotel',
    description: "A boutique hotel located directly across from People's Park, making it a convenient option for visitors exploring downtown Davao.",
    address: 'J. Camus Street, Poblacion District, Davao City, Philippines',
    area: 'Poblacion · Downtown',
    amenities: ['Air-conditioned guest rooms', 'Restaurant', 'Wi-Fi', 'Function rooms', 'Front desk and room assistance'],
    phones: [{ number: '(082) 224-0501', label: 'Landline' }, { number: '+63 917 167 1027', label: 'Mobile' }],
    email: 'stay@casaleticiadavao.com',
    links: [
      { kind: 'contact', url: 'https://casaleticiadavao.com/contact/' },
      { kind: 'website', url: 'https://casaleticiadavao.com/' },
    ],
    image: { src: '/explore/Casa-Leticia%20Boutique-Hotel.png', alt: 'Casa Leticia Boutique Hotel' },
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Casa+Leticia+Boutique+Hotel+Davao',
    lastVerified: '2026-12-06',
  },
  {
    id: 'casa-leticia-business-inn',
    name: 'Casa Leticia Business Inn',
    category: 'hotel',
    description: 'A practical accommodation near the Ecoland Bus Terminal, suitable for visitors who prefer staying in the southern part of Davao City.',
    address: 'Maya Street, Ecoland, Matina, Davao City, Philippines',
    area: 'Matina · Ecoland',
    amenities: ['Air-conditioned guest rooms', 'Restaurant and breakfast options', 'Wi-Fi', 'Meeting and business facilities', 'Front desk assistance'],
    phones: [{ number: '(082) 296-0501', label: 'Landline' }, { number: '+63 917 700 4105', label: 'Mobile' }],
    links: [{ kind: 'website', url: 'https://casaleticiadavao.com/' }],
    image: { src: '/explore/Casa-Leticia%20Business-Inn.png', alt: 'Casa Leticia Business Inn' },
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Casa+Leticia+Business+Inn+Davao',
    lastVerified: '2026-12-06',
  },

  // ---------- Airbnb / Condominium (independently hosted units, not hotels) ----------
  {
    id: 'matina-enclaves',
    name: 'Matina Enclaves',
    category: 'condo',
    description: 'A residential condominium community in the Matina-Ecoland area, conveniently located near SM City Davao and nearby commercial establishments.',
    address: 'Eco West Drive, Matina, Davao City, Philippines',
    area: 'Matina · Ecoland',
    amenities: ['Residential condominium units', 'Swimming pool and recreational facilities, subject to building and guest access',
      'Secured residential community', 'Studio and multi-bedroom rental options', 'Convenient access to shopping and dining'],
    phones: [],
    links: [{ kind: 'airbnb-search', url: 'https://www.airbnb.com/s/Davao-City--Philippines/homes' }],
    image: { src: '/explore/Matina-Enclaves.png', alt: 'Matina Enclaves' },
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Matina+Enclaves+Davao',
    lastVerified: '2026-12-06',
  },
  {
    id: 'one-oasis-davao',
    name: 'One Oasis Davao',
    category: 'condo',
    description: 'A tropical-inspired condominium community located near SM City Davao, suitable for visitors looking for apartment-style accommodation.',
    address: 'Eco West Drive, Ecoland, Talomo, Davao City, Philippines',
    area: 'Ecoland · Talomo',
    amenities: ['Swimming pool', 'Clubhouse', 'Basketball court', "Children's play area", 'Gazebos', 'Landscaped surroundings',
      'Studio, one-bedroom, and two-bedroom unit options'],
    phones: [],
    links: [
      { kind: 'airbnb', url: 'https://www.airbnb.com/one-oasis-davao-davao-city-philippines/stays' },
      { kind: 'developer', url: 'https://www.filinvestlegacy.com/one-oasis-davao/' },
    ],
    image: { src: '/explore/One-Oasis.png', alt: 'One Oasis Davao' },
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=One+Oasis+Davao',
    lastVerified: '2026-12-06',
  },
  {
    id: 'verdon-parc',
    name: 'Verdon Parc',
    category: 'condo',
    description: 'A resort-inspired condominium community with landscaped surroundings, recreational facilities, and independently hosted rental units.',
    address: 'Ecoland Drive corner Peacock Street, Talomo, Davao City, Philippines',
    area: 'Ecoland · Talomo',
    amenities: ['Swimming pools', 'Clubhouse', 'Fitness facilities', 'Landscaped open spaces', 'Private balconies in selected units', 'Different unit configurations'],
    phones: [],
    links: [{ kind: 'airbnb', url: 'https://www.airbnb.com/verdon-parc-davao-city-philippines/stays' }],
    image: { src: '/explore/Verdon-Parc.png', alt: 'Verdon Parc' },
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Verdon+Parc+Davao',
    lastVerified: '2026-12-06',
  },
];

// ---------- Destinations ----------

export interface Destination {
  id: string;
  name: string;
  category: string;
  /** Rough location for visitors: downtown, or a trip outside the city centre. */
  area: 'Downtown' | 'Outside the city centre';
  description: string;
  address: string;
  activities: string[];
  /** Only set when confirmed with the destination. Left empty, the card says to check before visiting. */
  hours?: string;
  admission?: string;
  website?: string;
  mapsUrl: string;
  image?: ListingImage;
  lastVerified: string;
}

const cc = (author: string, license: string, version: string, file: string): PhotoCredit => ({
  author, license, licenseUrl: `https://creativecommons.org/licenses/by-sa/${version}`,
  source: `https://commons.wikimedia.org/wiki/File:${file}`,
});
const maps = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q).replace(/%20/g, '+')}`;

export const DESTINATIONS: Destination[] = [
  {
    id: 'peoples-park',
    name: "People's Park",
    category: 'Park',
    area: 'Downtown',
    description: "A landscaped public park in the heart of the city, known for its sculptures celebrating the indigenous peoples of Mindanao, shaded gardens and walking paths.",
    address: 'J. Camus Street, Poblacion District, Davao City',
    activities: ['Garden stroll', 'Indigenous-themed sculptures', 'Photo stops', 'Family time'],
    mapsUrl: maps("People's Park Davao City"),
    image: { src: '/explore/peoples-park.webp', alt: "The dome entrance of People's Park, Davao City",
      credit: cc('Robert Ryan U. Ong', 'CC BY-SA 3.0', '3.0', "People%27s_Park,_Davao_City,_Philippines_(1_May_2010).jpg") },
    lastVerified: '2026-12-06',
  },
  {
    id: 'national-museum-davao',
    name: 'National Museum of the Philippines – Davao',
    category: 'Museum',
    area: 'Downtown',
    description: 'The regional museum of the National Museum of the Philippines, with galleries on the cultural and natural heritage of Davao and Mindanao.',
    address: 'J. Camus Street, Poblacion District, Davao City',
    activities: ['Heritage galleries', 'Indigenous textiles and artefacts', 'Learn about Mindanao'],
    mapsUrl: maps('National Museum of the Philippines Davao'),
    image: { src: '/explore/national-museum.webp', alt: 'Textile and artefact displays at the National Museum of the Philippines – Davao',
      credit: cc('Herbertkikoy', 'CC BY-SA 4.0', '4.0', 'National_Museum_of_the_Philippines_-_Davao_City_29.jpg') },
    lastVerified: '2026-12-06',
  },
  {
    id: 'museo-dabawenyo',
    name: 'Museo Dabawenyo',
    category: 'Museum',
    area: 'Downtown',
    description: "The city's own museum, presenting Davao's history and the cultures of the communities that shaped it.",
    address: 'A. Mabini Extension, Poblacion District, Davao City',
    activities: ['City history exhibits', 'Cultural artefacts', 'Learn about Davao'],
    mapsUrl: maps('Museo Dabawenyo Davao City'),
    image: { src: '/explore/museo-dabawenyo.webp', alt: 'Exhibits inside Museo Dabawenyo',
      credit: cc('Herbertkikoy', 'CC BY-SA 4.0', '4.0', 'Museo_Dabawenyo,_Exhibits,_August_2026-_13.jpg') },
    lastVerified: '2026-12-06',
  },
  {
    id: 'san-pedro-cathedral',
    name: 'San Pedro Metropolitan Cathedral',
    category: 'Heritage & Faith',
    area: 'Downtown',
    description: 'The seat of the Archdiocese of Davao, dedicated to Saint Peter, with distinctive modern architecture in the city centre.',
    address: 'San Pedro Street, Poblacion District, Davao City',
    activities: ['Attend Mass', 'Architecture', 'Quiet reflection'],
    mapsUrl: maps('San Pedro Metropolitan Cathedral Davao City'),
    image: { src: '/explore/san-pedro-cathedral.webp', alt: 'San Pedro Metropolitan Cathedral, Davao City',
      credit: cc('patrickroque01', 'CC BY-SA 4.0', '4.0', 'San_Pedro_Cathedral_(Poblacion,_Davao_City;_11-25-2021).jpg') },
    lastVerified: '2026-12-06',
  },
  {
    id: 'roxas-night-market',
    name: 'Roxas Night Market',
    category: 'Food & Market',
    area: 'Downtown',
    description: 'An evening street market along M. Roxas Avenue, with local street food, grilled favourites, fresh fruit and stalls for clothes and souvenirs.',
    address: 'M. Roxas Avenue, Poblacion District, Davao City',
    activities: ['Street food', 'Local fruit', 'Souvenir shopping', 'Evening stroll'],
    mapsUrl: maps('Roxas Night Market Davao City'),
    image: { src: '/explore/roxas-night-market.webp', alt: 'Food stalls at the Roxas Night Market',
      credit: cc('Wolfgang Hägele', 'CC BY-SA 4.0', '4.0', 'Roxas_Night_Market_Davao_2026-11-08_II.jpg') },
    lastVerified: '2026-12-06',
  },
  {
    id: 'eden-nature-park',
    name: 'Eden Nature Park & Resort',
    category: 'Nature',
    area: 'Outside the city centre',
    description: 'A mountain nature park and resort in the cool uplands of Toril District, with forested trails, gardens and open-air views.',
    address: 'Toril District, Davao City',
    activities: ['Nature walks', 'Gardens', 'Outdoor activities', 'Cool-climate day trip'],
    mapsUrl: maps('Eden Nature Park and Resort Davao City'),
    image: { src: '/explore/eden-nature-park.webp', alt: 'The entrance road of Eden Nature Park',
      credit: cc('Michael E. Peligro', 'CC BY-SA 4.0', '4.0', 'Eden_Nature_Park_panorama.jpg') },
    lastVerified: '2026-12-06',
  },
  {
    id: 'crocodile-park',
    name: 'Davao Riverfront Crocodile Park & Zoo',
    category: 'Wildlife',
    area: 'Outside the city centre',
    description: 'A wildlife park in Riverfront Corporate City, home to crocodiles and a range of other animals. A popular family outing.',
    address: 'Riverfront Corporate City, Ma-a, Davao City',
    activities: ['Crocodile enclosures', 'Wildlife exhibits', 'Family outing'],
    mapsUrl: maps('Davao Riverfront Crocodile Park and Zoo'),
    image: { src: '/explore/crocodile-park.webp', alt: 'Grounds of the Davao Crocodile Park',
      credit: cc('Teemu Väisänen', 'CC BY-SA 4.0', '4.0', 'Davao_Crocodile_Park_01.jpg') },
    lastVerified: '2026-12-06',
  },
  {
    id: 'philippine-eagle-center',
    name: 'Philippine Eagle Center',
    category: 'Wildlife & Conservation',
    area: 'Outside the city centre',
    description: 'The conservation centre of the Philippine Eagle Foundation, where visitors can see the critically endangered Philippine eagle, the national bird.',
    address: 'Calinan–Baguio Road, Baguio District, Davao City',
    activities: ['See the Philippine eagle', 'Conservation talks', 'Forest setting'],
    mapsUrl: maps('Philippine Eagle Center Davao City'),
    image: { src: '/explore/philippine-eagle-center.webp', alt: 'A Philippine eagle perched at the Philippine Eagle Center',
      credit: { author: 'Constantine Agustin from Manila, Philippines', license: 'CC BY-SA 2.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0',
        source: 'https://commons.wikimedia.org/wiki/File:Pithecophaga_jefferyi_-Philippine_Eagle_Center,_Davao_City,_Philippines-8a.jpg' } },
    lastVerified: '2026-12-06',
  },
];

// ---------- Hero ----------
export const EXPLORE_HERO: ListingImage = {
  src: '/explore/davao-skyline-1920.webp',
  srcSet: '/explore/davao-skyline-960.webp 960w, /explore/davao-skyline-1920.webp 1920w',
  alt: 'View over Davao City towards the mountains',
  credit: cc('Teemu Väisänen', 'CC BY-SA 4.0', '4.0', 'Davao_City_skyline_01.jpg'),
};

// ---------- Food, Shopping & Experiences (future) ----------
/** Planned categories. Add entries to EXPERIENCES and the section switches from "coming soon" to a directory. */
export const EXPERIENCE_CATEGORIES = [
  'Local food and restaurants', 'Shopping malls', 'Coffee shops', 'Night markets', 'Nightlife', 'Samal Island and beaches', 'Local delicacies',
] as const;
export type ExperienceCategory = (typeof EXPERIENCE_CATEGORIES)[number];
export interface Experience extends Omit<Destination, 'category'> { category: ExperienceCategory }
export const EXPERIENCES: Experience[] = [];
