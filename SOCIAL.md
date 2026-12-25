# Espace social et coaching · version 3.15.2

## Utilisation

Le site et Windows utilisent le même compte. Sur le site, ouvrez **Explorer → Amis et équipes**. Sous Windows, ouvrez **Social**. Le bouton Amis à côté du profil permet de discuter ou de rejoindre les demandes depuis chaque page de l’espace connecté. Pour recevoir une demande, autorisez la recherche dans **Amis → Confidentialité**. Le partage de l’historique, du rang déclaré, des objectifs, des réglages et de la présence reste distinct. Par défaut, la liste d’amis et les entraînements ne sont visibles que par le titulaire. Le statut reflète l’activité de cet espace et les choix du titulaire.

Un propriétaire peut ouvrir une équipe, choisir les permissions de chaque rôle et inviter des joueurs. Une invitation directe est liée au destinataire. Un lien est utilisable une seule fois pendant 48 heures. Son destinataire doit se connecter et accepter. Lors de l’attribution d’une routine, chaque répétition nécessite un résultat du bon exercice, dans le bon logiciel, avec la durée et le seuil demandés. La validation est recalculée sur les données disponibles. Un résultat comparable enregistré dans la période peut compter même si le joueur l’a commencé hors de Mes programmes.

Les statistiques utilisent les jours du calendrier UTC. Les résultats déclarés et les lectures automatiques indiquent une provenance, sans certification indépendante. Les tendances par scénario demandent six essais sur au moins trois jours. Les trois derniers essais sont comparés aux trois précédents. Les logiciels et durées sont séparés. Les conseils restent indicatifs.

## Supprimer une équipe

Dans **Mes équipes**, ouvrez l’équipe puis descendez jusqu’à **Gérer l’équipe**. Seul le propriétaire actuel voit **Supprimer cette équipe**. Vérifiez le nom et le tag avant de choisir **Supprimer définitivement**. **Annuler** ou **Échap** ferme la fenêtre sans modifier l’équipe. Pour partir en laissant l’équipe active, transférez la propriété puis quittez l’équipe.

La suppression est irréversible. L’équipe disparaît pour tous ses membres sur le site et sous Windows. Les invitations, candidatures, messages d’équipe, événements et programmes associés disparaissent également. Les autres équipes, les comptes, les conversations privées entre amis et les résultats d’entraînement personnels restent disponibles.

## Composition et recrutement

1. Dans **Mes équipes**, créez une équipe ou ouvrez celle que vous gérez. Pour recevoir des candidatures, choisissez une équipe publique et activez le recrutement. Les postes recherchés restent indépendants des places occupées.
2. Dans **Inviter et recruter**, sélectionnez les amis à inviter et proposez éventuellement un poste. Depuis une conversation, **Inviter en équipe** propose les équipes pour lesquelles vous avez cette autorisation. Le destinataire peut aussi coller un lien ou son code dans **Rejoindre avec un code ou un lien**.
3. Après acceptation, utilisez **Attribuer** dans **Composition**. Chaque membre occupe au plus un poste parmi les cinq titulaires, le SUB et les trois coachs. Un remplacement laisse le membre précédent dans l’effectif. Si plusieurs responsables interviennent en même temps, actualisez la composition avant de réessayer.
4. Le propriétaire attribue les rôles dans **Effectif**, par exemple un coach principal et deux coachs assistants. Les droits sont communs aux membres d’un même rôle. Une invitation ou une place de coach ne donne aucun droit de gestion ou de consultation supplémentaire.

Les suggestions rapprochent le poste, le niveau, la région, la langue et les disponibilités indiqués dans la candidature des critères de l’équipe. Le responsable décide des admissions. Le tableau d’équipe présente les présences, les objectifs, le calendrier et les résultats selon les partages et les permissions.

## Architecture et accès

- Le schéma privé aim_social regroupe relations, permissions, programmes, évaluations, messages, événements et notifications. Chaque table est soumise à RLS et les rôles clients n’ont pas d’accès direct.
- L’Edge Function aim-social vérifie la session Web avec getUser, ou calcule l’empreinte du jeton d’appareil Windows. Le point d’entrée SQL réservé au service vérifie que l’appareil est toujours associé. Le client ne choisit pas son identité.
- Les mises à jour utilisent un identifiant unique de requête par auteur. Une nouvelle tentative avec le même identifiant ne rejoue pas l’écriture. Une interruption après la création d’un lien peut imposer d’en générer un nouveau car seul son condensat est conservé.
- Le navigateur reçoit un signal Realtime limité à sa propre révision. Sous Windows, le processus principal ouvre un flux HTTPS partagé entre le panneau et la page sociale. Le service aim-social-live vérifie la liaison de l’appareil à chaque changement et transmet uniquement le numéro de révision. Le flux est renouvelé automatiquement. Les contenus sont relus via le service. Un contrôle périodique vérifie l’état lorsque la page est visible, toutes les 60 secondes sur le site et 20 secondes dans l’onglet Windows. Les droits sont contrôlés à chaque requête. Le contenu déjà affiché peut rester visible jusqu’à la prochaine actualisation.
- Les résultats Windows sont lus depuis les appareils associés et dédoublonnés par identifiant. Les notes personnelles et les identifiants des appareils sont exclus de la vue du coach. Les exercices chronométrés dans la page sociale ont un journal séparé des séances web classiques. Ils ne créent pas de rang ou de ressenti artificiel.
- Les logos et bannières sont conservés en WebP de taille limitée avec les équipes. Aucun bucket de fichiers ouvert. Les VOD sont des liens HTTPS. L’export des contributions sociales complète l’export d’entraînement. Les rapports exportés sortent du contrôle des autorisations de l’application.

## Vérification et déploiement

La migration 20261218163000_aim_social_teams_coaching_v1.sql s’applique après les migrations existantes, en une transaction. La migration 20261218215206_social_live_updates.sql ajoute les signaux de résultat et la vérification réservée au relais Windows. Ne pas rejouer ces migrations sur une base déjà migrée. L’Edge Function utilise les secrets serveur existants de Supabase. Seuls les fichiers recensés dans scripts/public-assets.txt sont publiés sur Pages. Les modules social-*.mjs, hors points d’entrée web et minuteur web, et les feuilles de style social*.css sont partagés avec le dossier public/social de Windows.

Appliquez ensuite `supabase/migrations/20261221224713_social_team_lineups.sql`. Cette extension conserve les anciennes opérations, ajoute `teams.lineup` et enrichit les réponses de l’équipe. Le point d’entrée reste inchangé. Pour restaurer le comportement précédent, rétablissez les anciens clients puis exécutez `supabase/rollback/20261221224713_social_team_lineups.sql`. Les colonnes de composition, de propositions et de candidatures sont conservées pour une éventuelle réactivation. Vérifiez l’historique des migrations avant de réappliquer le changement.

Les migrations `20261222174825_social_team_deletion.sql` puis `20261225034427_social_team_deletion_cleanup.sql` ajoutent la suppression et vérifient le propriétaire actuel et la version transmise sous verrou. Le service retire les notifications et les accusés de lecture de cette équipe et signale le changement aux personnes concernées. Pour retirer la fonctionnalité, rétablissez les clients précédents puis exécutez `supabase/rollback/20261222174825_social_team_deletion.sql` avant tout retour à la version antérieure de la composition. Ce script ne restaure aucune donnée supprimée.

Les commandes ci-dessous vérifient les contrats et la base locale éphémère. Le banc PostgreSQL nécessite @electric-sql/pglite 0.6.0 dans la résolution des modules Node. Les tests ne créent aucun compte Supabase.

```sh
node --test tests/social-coaching-core.test.mjs tests/social-edge-core.test.mjs tests/social-live-core.test.mjs
node --test tests/site-team-editor-core.test.mjs tests/site-team-lineup-core.test.mjs
node tests/social-database.mjs
python scripts/build_public.py
python tests/check_public_artifact.py
```

Le retour arrière applicatif consiste à restaurer la version précédente du site et du logiciel. Pour suspendre les accès, désactiver aim-social-live puis aim-social ou retirer à service_role le droit d’exécuter public.aim_social_api(uuid,text,text,jsonb,uuid). Préserver le schéma et les historiques. Toute suppression de données exige un examen séparé.

## Limites de cette bêta

Les vues sont paginées. L’historique social traite les 1 000 derniers résultats disponibles par joueur et la vue du coach analyse dix membres par page. Les rapports portent sur la sélection. Les attributions sont limitées à 100 joueurs par opération. Les rappels sont calculés dans la demi-heure avant l’événement quand Social est ouvert. Aucun envoi en arrière-plan n’est promis. Les préférences sont par catégorie. Les classements sont activés ou désactivés pour l’équipe ensemble.

Les données de match Riot sont absentes de ces vues. L’accès aux statistiques compétitives, la recherche Riot ID, les comparaisons par saison, carte, arme ou agent et les mesures de l’impact des routines sur les matchs nécessitent une intégration approuvée et le consentement de chaque joueur. Voir [la documentation VALORANT](https://developer.riotgames.com/docs/valorant) et [les règles générales Riot](https://developer.riotgames.com/policies/general). Le calcul préparatoire de comparaison des parties reste isolé des écrans tant que les données autorisées manquent.

Les délais de conservation des journaux, le traitement des signalements et les procédures d’exercice des droits doivent être validés par le responsable du service avant un déploiement à grande échelle. Les tests techniques ne constituent pas une certification de conformité.
