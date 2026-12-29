# Ricochet

Application web open source de chaînes de bonnes actions. Quand on fait une bonne action, on donne un jeton physique (QR code + identifiant) à la personne aidée. Elle le scanne, raconte la bonne action reçue, puis le transmet à son tour. Le site retrace le voyage de chaque jeton.

Principe fondateur : **rien à gagner**. Pas de points, de classement, de badges ni de compteurs personnels. On met en avant des histoires, pas des chiffres.

## Sources de vérité

- `docs/conception.md` : document de conception complet (parcours, règles de gestion, modération, RGPD, écrans, modèle de données, plan de développement). **Le lire avant toute tâche fonctionnelle.** En cas de doute, il fait foi.
- `docs/maquettes/` : maquettes de tous les écrans V1 (fichiers `.dc.html`, à lire comme référence de structure, de textes et de styles). Version interactive : https://claude.ai/artifact/8iVWD1ZRFodRCj1uQTLH1c

## Stack

- Next.js (App Router), TypeScript, Node.js 24 LTS
- PostgreSQL + Prisma
- Tailwind CSS v4 + shadcn/ui (pas de MUI)
- React Hook Form + Zod (validation partagée navigateur / serveur)
- next-intl (FR par défaut, EN dès la V1)
- Leaflet + OpenStreetMap
- npm, Vitest (unitaires), Playwright (parcours clés : scan, réclamation, signalement)

## Conventions

- **Code, noms de tables, commentaires et commits en anglais.** Interface en français et en anglais.
- Correspondance des noms : Jeton → `Token`, Lot → `Batch`, Detenteur → `Holder`, Passage → `Passage`, Recit → `Story`, VersionRecit → `StoryVersion`, Signalement → `Report`, DecisionModeration → `ModerationDecision`, AbonnementJeton → `TokenSubscription`, AbonnementPush → `PushSubscription`, JetonDuMois → `TokenOfTheMonth` (tableau complet : section 16 de `docs/conception.md`).
- **Dépôt public : aucun secret versionné.** Mots de passe, clés, ports et adresses du Raspberry Pi uniquement dans des `.env` ignorés par git ; fournir un `.env.example`.
- Développeur unique : pas de relecture obligatoire, mais lint, typecheck et tests doivent passer sur chaque pull request (GitHub Actions).

## Règles d'interface à respecter

- Mobile d'abord (390 px), tutoiement partout, ton simple et chaleureux.
- Charte : couleur principale `#A13923` (jamais de texte blanc sur `#D96248`), secondaire `#396850`, fond `#FFF8F5`, texte `#1F1B18`, texte secondaire `#57423D`. Titres en Newsreader, texte en Plus Jakarta Sans. Boutons en pilule, cartes très arrondies (section 11).
- **Pas de petits textes d'explication** sauf vraie raison (conséquence non devinable, action invisible, action bloquée).
- Bouton d'envoi grisé tant que le formulaire est incomplet, avec une phrase dessous qui dit ce qu'il manque.
- Écrans de saisie sans barre de navigation. Barre de navigation : Accueil, Mes jetons, **Scanner** (centre), Notifications, Compte.
- « Je viens de recevoir ce jeton » n'apparaît **que** si la page est ouverte par scan ou saisie de l'identifiant (`/j/<identifiant>?scan=1`), jamais pour le détenteur actuel.
- Identifiants de jetons : 12 caractères en 3 blocs de 4 (`4F7K-2QXM-H8TB`), sans caractères ambigus ; tirets et casse facultatifs à la saisie ; 10 identifiants introuvables max par heure et par appareil.

## Hébergement V1

- Raspberry Pi 4 déjà exposé sur Internet par le porteur du projet, **en 32 bits (ARMv7) pour le moment** ; passage en 64 bits (ARM64) recommandé plus tard.
- Deux conteneurs Docker : `app` (Next.js `standalone`, avec le planificateur : tirage du jeton du mois par une tâche quotidienne à 00:05 dès que le mois n’en a pas, email quotidien aux admins) et `db` (PostgreSQL, volume persistant).
- Image construite par GitHub Actions pour `linux/arm64` et `linux/arm/v7` ; on ne compile pas sur le Pi. Base Alpine : Node.js 24 n’a plus d’image officielle ARMv7.
- **Aucun module natif (`.node`) dans l’app** : la construction de l’image échoue s’il y en a un. Pas de `next/image` optimisé (`sharp` est exclu).
- Au démarrage, `scripts/migrate.mjs` applique les migrations à la place de `prisma migrate deploy` (pas de moteur Prisma en ARMv7). Chaque migration tourne dans une transaction : pas de `CREATE INDEX CONCURRENTLY`.
- Ports fournis plus tard, via variables d'environnement.
- Sauvegarde nocturne de la base (`pg_dump`) copiée hors du Pi.

## Plan et avancement

Plan détaillé : section 15 de `docs/conception.md`.

1. Socle : **code terminé**, en attente du déploiement sur le Pi
2. Jetons : **code terminé**, à valider par une impression et un scan au téléphone
3. Réclamation : **terminé** (une chaîne fonctionne sans compte, vérifié par un test e2e)
4. Comptes : **terminé** (un compte se crée, retrouve ses jetons et suit leur voyage, vérifié par un test e2e)
5. Modération : **terminé** (un signalement est traité de bout en bout par un admin, sur ordinateur et sur téléphone, vérifié par un test e2e)
6. Notifications : **code terminé**, à valider par une vraie notification sur un téléphone après le déploiement (HTTPS et clés VAPID)
7. Finitions et lancement (textes légaux, jeton du mois, accessibilité) : **code terminé**, à ouvrir après le déploiement, les pages légales complétées et un test avec de vrais jetons dans l’entourage

Mettre à jour cette liste à la fin de chaque lot.

## Décisions prises

- Licence : **AGPL-3.0** (fichier `LICENSE`). Le dépôt GitHub est public.
- Emails : **Brevo**, en SMTP (variables `SMTP_*`), avec un `SMTP_FROM` qui reçoit les réponses.
- Lieux : recherche de ville et nom du lieu via Nominatim (OpenStreetMap), avec attribution et au plus 1 requête par seconde.
- Adresse publique du site : un **sous-domaine** d’un domaine du porteur du projet, dans `APP_URL` (sert aux QR codes et aux emails). Elle ne doit plus changer une fois des jetons imprimés.
- Pages légales : texte complet ; seule l’identité (éditeur, adresse, hébergeur, contact) vient de variables d’environnement et affiche `[à compléter]` tant qu’elle manque.
- Durées de conservation : notifications 365 jours, signalements 1 an après la décision, journal de modération 3 ans (effacés par le nettoyage de nuit, constantes dans `src/server/purge.ts`) ; sauvegardes 14 jours, sur le Pi comme hors du Pi ; journaux du reverse proxy 14 jours (réglés côté proxy).
- Sauvegarde hors du Pi : **Backblaze B2**, région UE, bucket privé chiffré, via rclone (`BACKUP_RCLONE_REMOTE`).
- Déconnexion : elle oublie aussi le navigateur comme détenteur, sauf s’il garde des passages pas encore rattachés à un compte (le cookie est alors leur seul lien).
- Jeton du mois : choisi par une tâche quotidienne dès que le mois n’en a pas ; son code n’apparaît jamais publiquement ; l’identité légale vient de variables d’environnement.

## Décisions en attente

- Aucune avant le déploiement. Le nom exact du sous-domaine est choisi au déploiement.
