export type LocationSuggestion = {
  id: number;
  name: string;
  context: string;
};

export function placeQuery(value: string) {
  const tokens = value.trim().normalize('NFC').match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
  return tokens.slice(0, 8).map(token => token + ':*').join(' & ');
}

export function locationContext(place: {
  name:string; region:string|null; district:string|null; country:string; feature:string;
}) {
  const kinds: Record<string,string> = {
    'A.PCLI':'Country', 'A.ADM1':'State or region', 'A.ADM2':'District', 'P.PPLC':'Capital',
    'P.PPLA':'Regional capital', 'P.PPLX':'Neighborhood',
  };
  const group=place.feature.split('.')[0];
  const kind=kinds[place.feature] ?? (group==='P'?'Populated place':group==='A'?'Administrative area':'Geographic feature');
  const parents=[place.district,place.region,place.country].filter((name):name is string=>!!name&&name!==place.name);
  return [kind,...new Set(parents)].join(' · ');
}
