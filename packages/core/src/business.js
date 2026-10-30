// Business profile ("Business info" in the dashboard SEO tab): who is behind a page and
// where. Stored in page.settings (keys starting with "biz"). It tells search engines and AI
// assistants what kind of page this is (schema.org Person / Organization / LocalBusiness),
// fills in the automatic search title and feeds the SEO score.
// To add a category: add a line to BUSINESS_CATEGORIES (schema = a schema.org type).

export const BUSINESS_CATEGORIES = [
  { value: 'LocalBusiness', schema: 'LocalBusiness', en: 'Local business', es: 'Negocio local' },
  { value: 'restaurant', schema: 'Restaurant', en: 'Restaurant', es: 'Restaurante' },
  { value: 'foodtruck', schema: 'FoodEstablishment', en: 'Food truck', es: 'Food truck' },
  { value: 'cafe', schema: 'CafeOrCoffeeShop', en: 'Café', es: 'Cafetería' },
  { value: 'bakery', schema: 'Bakery', en: 'Bakery', es: 'Panadería y repostería' },
  { value: 'bar', schema: 'BarOrPub', en: 'Bar', es: 'Bar' },
  { value: 'store', schema: 'Store', en: 'Store', es: 'Tienda' },
  { value: 'clothing', schema: 'ClothingStore', en: 'Clothing store', es: 'Tienda de ropa' },
  { value: 'beauty', schema: 'BeautySalon', en: 'Beauty salon', es: 'Salón de belleza' },
  { value: 'barber', schema: 'HairSalon', en: 'Barbershop / hair salon', es: 'Barbería / peluquería' },
  { value: 'nails', schema: 'NailSalon', en: 'Nail salon', es: 'Salón de uñas' },
  { value: 'spa', schema: 'DaySpa', en: 'Spa', es: 'Spa' },
  { value: 'gym', schema: 'ExerciseGym', en: 'Gym / fitness', es: 'Gimnasio / fitness' },
  { value: 'health', schema: 'MedicalBusiness', en: 'Health', es: 'Salud' },
  { value: 'pets', schema: 'PetStore', en: 'Pets', es: 'Mascotas' },
  { value: 'events', schema: 'LocalBusiness', en: 'Events and parties', es: 'Fiestas y eventos' },
  { value: 'photography', schema: 'ProfessionalService', en: 'Photography', es: 'Fotografía' },
  { value: 'money', schema: 'FinancialService', en: 'Money transfers', es: 'Envíos de dinero' },
  { value: 'finance', schema: 'FinancialService', en: 'Finance and insurance', es: 'Finanzas y seguros' },
  { value: 'realestate', schema: 'RealEstateAgent', en: 'Real estate and rentals', es: 'Bienes raíces y alquileres' },
  { value: 'lodging', schema: 'LodgingBusiness', en: 'Lodging', es: 'Hospedaje' },
  { value: 'travel', schema: 'TravelAgency', en: 'Travel agency', es: 'Agencia de viajes' },
  { value: 'auto', schema: 'AutomotiveBusiness', en: 'Automotive', es: 'Automotriz' },
  { value: 'home', schema: 'HomeAndConstructionBusiness', en: 'Home services and construction', es: 'Servicios del hogar y construcción' },
  { value: 'cleaning', schema: 'HomeAndConstructionBusiness', en: 'Cleaning', es: 'Limpieza' },
  { value: 'legal', schema: 'LegalService', en: 'Legal services', es: 'Servicios legales' },
  { value: 'professional', schema: 'ProfessionalService', en: 'Professional services', es: 'Servicios profesionales' },
  { value: 'education', schema: 'EducationalOrganization', en: 'Education and classes', es: 'Educación y clases' },
  { value: 'entertainment', schema: 'EntertainmentBusiness', en: 'Entertainment', es: 'Entretenimiento' },
];

const isBiz = { key: 'bizType', equals: 'business' };

export const businessFields = [
  { key: 'bizType', type: 'select', label: 'This page is about', default: '', options: [
    { value: '', label: 'Not set' },
    { value: 'person', label: 'A person (creator, professional, artist…)' },
    { value: 'organization', label: 'A brand or organization (online, no shop)' },
    { value: 'business', label: 'A local business (customers visit or it serves an area)' },
  ], help: 'Tells Google and AI assistants (ChatGPT, Perplexity, Gemini…) what your page is.' },
  { key: 'bizCategory', type: 'select', label: 'Category', default: 'LocalBusiness', showIf: isBiz,
    options: BUSINESS_CATEGORIES.map((c) => ({ value: c.value, label: c.en })) },
  { key: 'bizJob', type: 'text', label: 'What you do', max: 60, showIf: { key: 'bizType', equals: 'person' }, placeholder: 'Photographer, real estate agent…' },
  { key: 'bizCity', type: 'text', label: 'City', max: 60, placeholder: 'Orlando' },
  { key: 'bizRegion', type: 'text', label: 'State / region', max: 60, placeholder: 'FL' },
  { key: 'bizCountry', type: 'text', label: 'Country', max: 60, placeholder: 'United States' },
  { key: 'bizArea', type: 'text', label: 'Area served', max: 120, placeholder: 'Central Florida · Chile and Venezuela…',
    help: 'Where your customers are, if it is wider than your city.' },
  { key: 'bizAddress', type: 'text', label: 'Street address', max: 150, showIf: isBiz,
    help: 'Only if customers can visit you. Food trucks: use the Today tab and the Route block instead.' },
  { key: 'bizPostal', type: 'text', label: 'ZIP / postal code', max: 12, showIf: isBiz },
  { key: 'bizPrice', type: 'select', label: 'Prices', default: '', showIf: isBiz, options: [
    { value: '', label: 'Not set' }, { value: '$', label: '$ · Inexpensive' }, { value: '$$', label: '$$ · Moderate' },
    { value: '$$$', label: '$$$ · Expensive' }, { value: '$$$$', label: '$$$$ · Very expensive' },
  ] },
];

export const BUSINESS_KEYS = businessFields.map((f) => f.key);

const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim();

/** The business profile of a page, cleaned. */
export function businessOf(page) {
  const s = page?.settings || {};
  const type = ['person', 'organization', 'business'].includes(s.bizType) ? s.bizType : '';
  const category = type === 'business' ? BUSINESS_CATEGORIES.find((c) => c.value === s.bizCategory) || BUSINESS_CATEGORIES[0] : null;
  return {
    type, category,
    job: type === 'person' ? clean(s.bizJob) : '',
    city: clean(s.bizCity), region: clean(s.bizRegion), country: clean(s.bizCountry), area: clean(s.bizArea),
    address: type === 'business' ? clean(s.bizAddress) : '', postal: type === 'business' ? clean(s.bizPostal) : '',
    price: type === 'business' && /^\${1,4}$/.test(s.bizPrice || '') ? s.bizPrice : '',
  };
}

/** "Food truck", "Fotógrafa"… in the language shown, or ''. */
export function businessLabel(page, lang = 'en') {
  const b = businessOf(page);
  if (b.category && b.category.value !== 'LocalBusiness') return b.category[lang] || b.category.en;
  return b.job;
}

/**
 * Title for the browser tab and search results.
 * The owner's SEO title, or "Name · Category in City" from the business profile, or the name.
 */
export function pageTitle(page, lang = 'en') {
  const s = page?.settings || {};
  const name = clean(page?.profile?.title) || `@${page?.slug || ''}`;
  if (clean(s.seoTitle)) return clean(s.seoTitle);
  const what = businessLabel(page, lang);
  const { city } = businessOf(page);
  if (!what && !city) return name;
  const tail = [what, city && `${lang === 'es' ? 'en' : 'in'} ${city}`].filter(Boolean).join(' ');
  return `${name} · ${tail.charAt(0).toUpperCase()}${tail.slice(1)}`;
}

/** Description for search results: the SEO description, or the bio. */
export const pageDescription = (page) => clean(page?.settings?.seoDescription || page?.profile?.bio || '');
