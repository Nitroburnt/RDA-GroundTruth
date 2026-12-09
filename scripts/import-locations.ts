import { loadEnvConfig } from '@next/env';
import { Pool, type PoolClient } from 'pg';
import { strFromU8, unzipSync } from 'fflate';

const base = 'https://download.geonames.org/export/dump/';
type Place = {
  id:number; name:string; search_text:string; country_code:string; country:string;
  region:string|null; district:string|null; feature:string; population:number;
};

async function download(file:string) {
  const response = await fetch(base + file, {signal:AbortSignal.timeout(120_000)});
  if(!response.ok) throw new Error('GeoNames download failed for '+file+' ('+response.status+').');
  return response;
}

async function readArchive(file:string) {
  const entries=unzipSync(new Uint8Array(await (await download(file+'.zip')).arrayBuffer()),
    {filter:entry=>entry.name===file+'.txt'});
  const data=entries[file+'.txt'];
  if(!data)throw new Error('Missing place data in '+file+'.zip.');
  return strFromU8(data);
}

async function writeBatch(client:PoolClient,places:Place[]) {
  if (!places.length)return;
  await client.query(`INSERT INTO geographic_places(id,name,search_text,country_code,country,region,district,feature,population)
    SELECT * FROM jsonb_to_recordset($1) AS place(id int,name text,search_text text,country_code text,country text,region text,district text,feature text,population bigint)
    ON CONFLICT (id) DO UPDATE SET name=excluded.name,search_text=excluded.search_text,country_code=excluded.country_code,
      country=excluded.country,region=excluded.region,district=excluded.district,feature=excluded.feature,population=excluded.population`,
    [JSON.stringify(places)]);
}

async function main() {
  loadEnvConfig(process.cwd());
  const requested=process.argv.slice(2).map(code=>code.toUpperCase());
  if(requested.some(code=>!/^[A-Z]{2}$/.test(code)))throw new Error('Use two-letter country codes.');
  const files=requested.length?[...new Set(requested)]:['cities500','IN'];
  const [countryText,regionText,districtText]=await Promise.all(
    ['countryInfo.txt','admin1CodesASCII.txt','admin2Codes.txt'].map(async file=>(await download(file)).text())
  );
  const countries=new Map(countryText.split(/\r?\n/).filter(line=>line&&!line.startsWith('#')).map(line=>{
    const columns=line.split('\t');
    return [columns[0],{name:columns[4],id:Number(columns[16]),population:Number(columns[7])||0}];
  }));
  for (const code of requested) if(!countries.has(code))throw new Error('Unknown country code '+code);
  const admin=(data:string)=>data.split(/\r?\n/).filter(Boolean).map(line=>line.split('\t'));
  const regions=admin(regionText);
  const districts=admin(districtText);
  const regionNames=new Map(regions.map(([code,name])=>[code,name]));
  const districtNames=new Map(districts.map(([code,name])=>[code,name]));

  function place(id:number,name:string,aliases:string,code:string,feature:string,population:number,regionCode?:string,districtCode?:string):Place {
    const region=regionNames.get(regionCode||'')||null;
    const district=districtNames.get(districtCode||'')||null;
    const country=countries.get(code)?.name||code;
    return {id,name,search_text:[name,aliases,region,district,country].filter(Boolean).join(' '),country_code:code,country,region,district,feature,population};
  }

  const pool=new Pool({connectionString:process.env.DATABASE_URL});
  try {
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      const adminPlaces=new Map<number,Place>();
      for(const [code,item] of countries) {
        if(item.id>0) adminPlaces.set(item.id,place(item.id,item.name,'',code,'A.PCLI',item.population));
      }
      for(const [rows,feature] of [[regions,'A.ADM1'],[districts,'A.ADM2']] as const){
        for(const [code,name,ascii,key] of rows){
          const id=Number(key);
          if(!id||!name)continue;
          const [countryCode,region]=code.split('.');
          adminPlaces.set(id,place(id,name,ascii,countryCode,feature,0,countryCode+'.'+region,feature==='A.ADM2'?code:undefined));
        }
      }
      const adminRows=[...adminPlaces.values()];
      for(let i=0;i<adminRows.length;i+=4000)await writeBatch(client,adminRows.slice(i,i+4000));
      for(const file of files){
        const data=await readArchive(file);
        let batch:Place[]=[];
        let offset=0;
        let count=0;
        while(offset<data.length){
          const newline=data.indexOf('\n',offset);
          const end=newline<0?data.length:newline;
          const [id,name,ascii,aliases,,,group,feature,code,,region,district,,,population]=data.slice(offset,end).split('\t');
          offset=end+1;
          if(!id||!name||!code)continue;
          const canonicalName=adminPlaces.get(Number(id))?.name||name;
          batch.push(place(Number(id),canonicalName,[name,ascii,aliases].join(' '),code,group+'.'+feature,Number(population)||0,
            code+'.'+region,[code,region,district].join('.')));
          count++;
          if(batch.length===4000){await writeBatch(client,batch);batch=[];}
        }
        await writeBatch(client,batch);
        console.log(file+': imported '+count.toLocaleString('en-IN')+' named places.');
      }
      await client.query('ANALYZE geographic_places');
      await client.query('COMMIT');
      const total=await client.query('SELECT count(*) AS total FROM geographic_places');
      console.log('Searchable GeoNames records: '+total.rows[0].total);
    } catch(error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1});
