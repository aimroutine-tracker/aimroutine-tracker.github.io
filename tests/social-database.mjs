// Local PostgreSQL only. No Supabase connection or production credentials.
import {createRequire} from 'node:module';
const {PGlite}=createRequire(import.meta.url)('@electric-sql/pglite');
import {readFile,readdir} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
export const uid=n=>'10000000-0000-4000-8000-00000000000'+n;
export async function setup() {
  const db=new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
    grant usage on schema auth to authenticated,service_role;
  `);
  const dir=new URL('supabase/migrations/',root);
  for(const name of (await readdir(dir)).filter(n=>n.endsWith('.sql')&&!/signup|beta/.test(n)).sort()){
    try{await db.exec(await readFile(new URL(name,dir),'utf8'));}
    catch(e){console.error('Migration',name,e.message,e.where,e.position,e.detail);throw e;}
  }
  for(let n=1;n<=4;n++){
    await db.query("insert into auth.users(id,raw_user_meta_data) values($1,jsonb_build_object('aim_username',$2::text))",[uid(n),'Player'+n]);
    await db.query("insert into aim_social.people(user_id) values($1)",[uid(n)]);
  }
  return db;
}
{
  let db;
  try{
    db=await setup();
    for(const file of ['social-friends.sql','social-teams.sql','social-coaching.sql','social-activity.sql','social-dispatch.sql','social-live.sql','social-lineup.sql','social-deletion.sql']){
      try{await db.exec(await readFile(new URL('tests/'+file,root),'utf8'));console.log(file,'pass');}
      catch(e){console.error(file,e.message,e.where,e.detail,e.position,e.internalQuery);throw e;}
    }
    console.log('PostgreSQL test database ready');
  }catch(e){console.error(e.message);process.exitCode=1;}finally{await db?.close();}
}
