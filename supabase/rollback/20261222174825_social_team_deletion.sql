-- Remove teams.delete and its cleanup together. This cannot recover deleted data.
-- Apply before rolling back the lineup API. teams_api_v2 retains its original grants.
begin;
drop function aim_social.teams_api(uuid,text,jsonb);
alter function aim_social.teams_api_v2(uuid,text,jsonb) rename to teams_api;
commit;
