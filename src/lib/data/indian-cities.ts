// ─── Indian city master ──────────────────────────────────────────────────────
// Backing list for the Quote Setup → Locations search-and-select. Locations are
// captured independently of subsidiaries: a quote can cover locations it has no
// registered subsidiary in, and vice versa.

export interface CityOption {
  /** Stable key — `city` slug; cities are unique across the list. */
  id: string;
  city: string;
  state: string;
}

export const INDIAN_CITIES: CityOption[] = [
  { id: 'ahmedabad', city: 'Ahmedabad', state: 'Gujarat' },
  { id: 'aurangabad', city: 'Aurangabad', state: 'Maharashtra' },
  { id: 'bengaluru', city: 'Bengaluru', state: 'Karnataka' },
  { id: 'bhilai', city: 'Bhilai', state: 'Chhattisgarh' },
  { id: 'bhopal', city: 'Bhopal', state: 'Madhya Pradesh' },
  { id: 'bhubaneswar', city: 'Bhubaneswar', state: 'Odisha' },
  { id: 'chandigarh', city: 'Chandigarh', state: 'Chandigarh' },
  { id: 'chennai', city: 'Chennai', state: 'Tamil Nadu' },
  { id: 'coimbatore', city: 'Coimbatore', state: 'Tamil Nadu' },
  { id: 'dehradun', city: 'Dehradun', state: 'Uttarakhand' },
  { id: 'delhi-ncr', city: 'Delhi NCR', state: 'Delhi' },
  { id: 'faridabad', city: 'Faridabad', state: 'Haryana' },
  { id: 'goa', city: 'Panaji', state: 'Goa' },
  { id: 'guwahati', city: 'Guwahati', state: 'Assam' },
  { id: 'gurugram', city: 'Gurugram', state: 'Haryana' },
  { id: 'hyderabad', city: 'Hyderabad', state: 'Telangana' },
  { id: 'indore', city: 'Indore', state: 'Madhya Pradesh' },
  { id: 'jaipur', city: 'Jaipur', state: 'Rajasthan' },
  { id: 'jamshedpur', city: 'Jamshedpur', state: 'Jharkhand' },
  { id: 'kanpur', city: 'Kanpur', state: 'Uttar Pradesh' },
  { id: 'kochi', city: 'Kochi', state: 'Kerala' },
  { id: 'kolkata', city: 'Kolkata', state: 'West Bengal' },
  { id: 'lucknow', city: 'Lucknow', state: 'Uttar Pradesh' },
  { id: 'ludhiana', city: 'Ludhiana', state: 'Punjab' },
  { id: 'madurai', city: 'Madurai', state: 'Tamil Nadu' },
  { id: 'mangaluru', city: 'Mangaluru', state: 'Karnataka' },
  { id: 'mumbai', city: 'Mumbai', state: 'Maharashtra' },
  { id: 'mysuru', city: 'Mysuru', state: 'Karnataka' },
  { id: 'nagpur', city: 'Nagpur', state: 'Maharashtra' },
  { id: 'nashik', city: 'Nashik', state: 'Maharashtra' },
  { id: 'noida', city: 'Noida', state: 'Uttar Pradesh' },
  { id: 'patna', city: 'Patna', state: 'Bihar' },
  { id: 'pune', city: 'Pune', state: 'Maharashtra' },
  { id: 'raipur', city: 'Raipur', state: 'Chhattisgarh' },
  { id: 'rajkot', city: 'Rajkot', state: 'Gujarat' },
  { id: 'ranchi', city: 'Ranchi', state: 'Jharkhand' },
  { id: 'surat', city: 'Surat', state: 'Gujarat' },
  { id: 'thiruvananthapuram', city: 'Thiruvananthapuram', state: 'Kerala' },
  { id: 'vadodara', city: 'Vadodara', state: 'Gujarat' },
  { id: 'visakhapatnam', city: 'Visakhapatnam', state: 'Andhra Pradesh' },
];

/** Free-text city name → master entry. Used to resolve legacy single-string locations. */
export function findCity(city: string): CityOption | undefined {
  const q = city.trim().toLowerCase();
  return INDIAN_CITIES.find((c) => c.city.toLowerCase() === q);
}

/** Matches on city or state so "Maharashtra" surfaces Mumbai / Pune / Nagpur / Nashik. */
export function searchCities(query: string, exclude: string[] = [], limit = 7): CityOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const taken = new Set(exclude.map((c) => c.toLowerCase()));
  return INDIAN_CITIES
    .filter((c) => !taken.has(c.city.toLowerCase()))
    .filter((c) => c.city.toLowerCase().includes(q) || c.state.toLowerCase().includes(q))
    .slice(0, limit);
}
