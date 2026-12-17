# VALORANT catalog and shared progress motion

Snapshot verified 2026-12-16: ranked V26 Act 6 / patch 13.11; rotation from 13.08. All 30 playable agents, all 20 firearms and tactical knife (21 total). Official sources: https://playvalorant.com/en-us/agents/ , https://playvalorant.com/en-us/maps/ , https://playvalorant.com/en-us/arsenal/ , https://playvalorant.com/en-us/news/game-updates/valorant-patch-notes-13-08/ and https://playvalorant.com/en-us/news/game-updates/valorant-patch-notes-13-11/ . Warden is confirmed in patch notes but absent from the official arsenal page. Its verified base-weapon image was retrieved from the VALORANT Wiki entry https://wiki.playvalorant.com/en-us/Warden (Warden.png) and optimized to WebP. Agent, map and weapon artwork compiled from named items on Riot's official pages into local WebP atlases (30 agents, seven maps, 20 weapons, plus the separate Warden image from the VALORANT Wiki). © Riot Games. No API call or key. Thirty deterministic fictional matches cover each catalog entry; pagination limits the displayed history/chart to eight, aggregate KPIs cover the full selection. No real player stats. Shared motion enhancement is loaded through site.js on all 13 pages; animates recognized statistical/progress bars when visible, respects reduced motion, deliberately leaves live timers and navigation unchanged.

## Map panorama correction
The former 180×80 tactical-map atlas is replaced by seven distinct 800×240 WebP banners, using individually verified panoramic scenes from https://playvalorant.com/en-us/maps/. The banner is cropped with object-fit: cover, not stretched or rendered from a tactical plan. Source identifiers (Riot CMS):
- Abyss: news_live/53698d442a14b5a6be643d53eb970ac16442cb38-930x522.png
- Bind: news/7df1e6ee284810ef0cbf8db369c214a8cbf6578c-3840x2160.png
- Corrode: news_live/6e3e66577519c8290d874aa94d82e28aec2ccc3e-915x515.jpg
- Haven: news/bccc7b5f8647a4f654d4bb359247bce6e82c77ab-3840x2160.png
- Lotus: news/67d199e0f7108bc60e8293d3f9a37538b0b55b11-3840x2160.png
- Summit: news_live/97986033c47822dad7ac5b1af24fa183b8b04983-915x515.jpg
- Sunset: news/5101e4ee241fbfca261bf8150230236c46c8b991-3840x2160.png
Base URL: https://cmsassets.rgpub.io/sanity/images/dsfx7636/ . © Riot Games.

## Individual transparent weapon images
Replaces weapon atlas and low-resolution thumbnail with 21 individual 384×144 transparent WebP canvases, sourced from the named original PNGs on https://wiki.playvalorant.com/en-us/Weapons (original files under /en-us/images/, Tactical Knife uses Melee.png). Transparency was checked and excess transparent padding trimmed before proportional scaling into a fixed canvas. © Riot Games. Main weapon categories continue to represent whole-match metrics, not weapon-specific shot data. No live API or external image request at runtime.

## Individual agent portraits and roles
Replaces the agent gallery atlas with 30 separate 256×256 transparent WebP portraits, sourced from the roster at https://wiki.playvalorant.com/en-us/Agents (original 1024×1024 named *_icon.png files; KAY/O uses KAYO_icon.png). All 30 original images and role labels were checked against the roster. © Riot Games. Role labels are localized in French and English. History and grouped agent metrics use the same local portrait, with readable textual fallback if the image cannot load. No external runtime image requests, no changes to fictional match values, weapons, maps or authentication.
