-- Restore the v1 team API in one transaction. Run only after this migration.
-- Retain assignments, application answers and suggestions under the original
-- private-table access rules. Reapplying the migration reuses these columns.
-- Existing team settings remain until the next edit with the v1 API.
begin;

drop function aim_social.teams_api(uuid,text,jsonb);
alter function aim_social.teams_api_v1(uuid,text,jsonb) rename to teams_api;
drop function aim_social.team_details(jsonb);
alter function aim_social.team_details_v1(jsonb) rename to team_details;

drop function aim_social.team_directory(uuid,jsonb);
drop function aim_social.set_lineup(uuid,jsonb);
drop function aim_social.recruitment_fields(jsonb,text);
drop trigger team_lineup_member_removed on aim_social.members;
drop function aim_social.lineup_member_removed();
drop index aim_social.team_directory_order;

commit;
