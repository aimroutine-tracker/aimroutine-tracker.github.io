# Espace social et coaching · version 3.14.0

## Utilisation

Le site et Windows utilisent le même compte. Sur le site, ouvrez **Explorer → Amis et équipes**. Sous Windows, ouvrez **Social**. Le bouton Amis à côté du profil permet de discuter ou de rejoindre les demandes depuis chaque page de l’espace connecté. Pour recevoir une demande, autorisez la recherche dans **Amis → Confidentialité**. Le partage de l’historique, du rang déclaré, des objectifs, des réglages et de la présence reste distinct. Par défaut, la liste d’amis et les entraînements ne sont visibles que par le titulaire. Le statut reflète l’activité de cet espace et les choix du titulaire.

Un propriétaire peut ouvrir une équipe, choisir les permissions de chaque rôle et inviter des joueurs. Une invitation directe est liée au destinataire. Un lien est utilisable une seule fois pendant 48 heures. Son destinataire doit se connecter et accepter. Lors de l’attribution d’une routine, chaque répétition nécessite un résultat du bon exercice, dans le bon logiciel, avec la durée et le seuil demandés. La validation est recalculée sur les données disponibles. Un résultat comparable enregistré dans la période peut compter même si le joueur l’a commencé hors de Mes programmes.

Les statistiques utilisent les jours du calendrier UTC. Les résultats déclarés et les lectures automatiques indiquent une provenance, sans certification indépendante. Les tendances par scénario demandent six essais sur au moins trois jours. Les trois derniers essais sont comparés aux trois précédents. Les logiciels et durées sont séparés. Les conseils restent indicatifs.

## Architecture et accès

- Le schéma privé aim_social regroupe relations, permissions, programmes, évaluations, messages, événements et notifications. Chaque table est soumise à RLS et les rôles clients n’ont pas d’accès direct.
- L’Edge Function aim-social vérifie la session Web avec getUser, ou calcule l’empreinte du jeton d’appareil Windows. Le point d’entrée SQL réservé au service vérifie que l’appareil est toujours associé. Le client ne choisit pas son identité.
- Les mises à jour utilisent un identifiant unique de requête par auteur. Une nouvelle tentative avec le même identifiant ne rejoue pas l’écriture. Une interruption après la création d’un lien peut imposer d’en générer un nouveau car seul son condensat est conservé.
- Le navigateur reçoit un signal Realtime limité à sa propre révision. Sous Windows, le processus principal ouvre un flux HTTPS partagé entre le panneau et la page sociale. Le service aim-social-live vérifie la liaison de l’appareil à chaque changement et transmet uniquement le numéro de révision. Le flux est renouvelé automatiquement. Les contenus sont relus via le service. Un contrôle périodique vérifie l’état lorsque la page est visible, toutes les 60 secondes sur le site et 20 secondes dans l’onglet Windows. Les droits sont contrôlés à chaque requête. Le contenu déjà affiché peut rester visible jusqu’à la prochaine actualisation.
- Les résultats Windows sont lus depuis les appareils associés et dédoublonnés par identifiant. Les notes personnelles et les identifiants des appareils sont exclus de la vue du coach. Les exercices chronométrés dans la page sociale ont un journal séparé des séances web classiques. Ils ne créent pas de rang ou de ressenti artificiel.
- Les logos et bannières sont conservés en WebP de taille limitée avec les équipes. Aucun bucket de fichiers ouvert. Les VOD sont des liens HTTPS. L’export des contributions sociales complète l’export d’entraînement. Les rapports exportés sortent du contrôle des autorisations de l’application.

## Vérification et déploiement

La migration 20261218163000_aim_social_teams_coaching_v1.sql s’applique après les migrations existantes, en une transaction. La migration 20261218215206_social_live_updates.sql ajoute les signaux de résultat et la vérification réservée au relais Windows. Ne pas rejouer ces migrations sur une base déjà migrée. L’Edge Function utilise les secrets serveur existants de Supabase. Seuls les fichiers recensés dans scripts/public-assets.txt sont publiés sur Pages. Les modules social-*.mjs, hors points d’entrée web et minuteur web, et les trois feuilles CSS sont partagés avec le dossier public/social de Windows.

Les commandes ci-dessous vérifient les contrats et la base locale éphémère. Le banc PostgreSQL nécessite @electric-sql/pglite 0.6.0 dans la résolution des modules Node. Les tests ne créent aucun compte Supabase.

```sh
node --test tests/social-coaching-core.test.mjs tests/social-edge-core.test.mjs tests/social-live-core.test.mjs
node tests/social-database.mjs
python scripts/build_public.py
python tests/check_public_artifact.py
```

Le retour arrière applicatif consiste à restaurer la version précédente du site et du logiciel. Pour suspendre les accès, désactiver aim-social-live puis aim-social ou retirer à service_role le droit d’exécuter public.aim_social_api(uuid,text,text,jsonb,uuid). Préserver le schéma et les historiques. Toute suppression de données exige un examen séparé.

## Limites de cette bêta

Les vues sont paginées. L’historique social traite les 1 000 derniers résultats disponibles par joueur et la vue du coach analyse dix membres par page. Les rapports portent sur la sélection. Les attributions sont limitées à 100 joueurs par opération. Les rappels sont calculés dans la demi-heure avant l’événement quand Social est ouvert. Aucun envoi en arrière-plan n’est promis. Les préférences sont par catégorie. Les classements sont activés ou désactivés pour l’équipe ensemble.

Les données de match Riot sont absentes de ces vues. L’accès aux statistiques compétitives, la recherche Riot ID, les comparaisons par saison, carte, arme ou agent et les mesures de l’impact des routines sur les matchs nécessitent une intégration approuvée et le consentement de chaque joueur. Voir [la documentation VALORANT](https://developer.riotgames.com/docs/valorant) et [les règles générales Riot](https://developer.riotgames.com/policies/general). Le calcul préparatoire de comparaison des parties reste isolé des écrans tant que les données autorisées manquent.

Les délais de conservation des journaux, le traitement des signalements et les procédures d’exercice des droits doivent être validés par le responsable du service avant un déploiement à grande échelle. Les tests techniques ne constituent pas une certification de conformité.
