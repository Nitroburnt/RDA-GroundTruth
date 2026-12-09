import { pool } from '@/lib/db';
import { locationContext, placeQuery, type LocationSuggestion } from '@/lib/location-search';

type Place = Parameters<typeof locationContext>[0] & { id:number };

export async function suggestLocations(value:string):Promise<LocationSuggestion[]> {
  const query=placeQuery(value);
  if(!query)return [];
  const result=await pool.query<Place>(`
    SELECT id,name,region,district,country,feature
    FROM geographic_places
    WHERE document @@ to_tsquery('simple',$1)
    ORDER BY (lower(name)=lower($2)) DESC, starts_with(lower(name),lower($2)) DESC,
      CASE WHEN feature='A.PCLI' THEN 0 WHEN feature='A.ADM1' THEN 1 WHEN feature LIKE 'P.%' THEN 2
           WHEN feature='A.ADM2' THEN 3 ELSE 4 END,
      (country_code='IN') DESC, population DESC, length(name), name, id
    LIMIT 12`,[query,value]);
  return result.rows.map(place=>({id:place.id,name:place.name,context:locationContext(place)}));
}
