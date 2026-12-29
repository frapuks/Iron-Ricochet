# Ricochet

Ricochet retrace des chaînes de bonnes actions.

Quand tu fais une bonne action, tu donnes un **jeton physique** à la personne aidée : un petit objet avec un QR code et un identifiant (`4F7K-2QXM-H8TB`). Elle le scanne, raconte la bonne action reçue, puis le transmet à son tour à quelqu'un qu'elle aide. Le site garde le voyage de chaque jeton : une carte et les récits de celles et ceux qui l'ont eu en main.

Le principe fondateur : **rien à gagner**. Pas de points, de classement, de badges ni de compteurs personnels. On met en avant des histoires, pas des chiffres.

## Ce que fait l'application

- **Scanner un jeton** (ou taper son identifiant) pour voir son voyage et le réclamer quand on vient de le recevoir.
- **Raconter** la bonne action reçue, avec un lieu (ville seulement ou point précis) et une date. Celui qui a donné le jeton peut ajouter sa version.
- **Sans compte** : un simple pseudo suffit. **Avec un compte** : on retrouve ses jetons, on modifie ses récits et on suit le voyage de ses jetons (notifications dans le site, par email ou en push).
- **Jeton du mois** : chaque mois, un voyage est mis en avant sur la page d'accueil, avec l'accord des personnes concernées.
- **Modération** : chacun peut signaler un récit, et les admins traitent les signalements (masquer, supprimer, marquer un passage comme contesté, etc.).
- **Interface** en français et en anglais, mobile d'abord, avec un mode sombre.

## Stack

- [Next.js](https://nextjs.org) (App Router), TypeScript, Node.js 24
- PostgreSQL et [Prisma](https://www.prisma.io)
- Tailwind CSS v4 et shadcn/ui
- React Hook Form et Zod (la même validation dans le navigateur et sur le serveur)
- next-intl pour les traductions
- Leaflet et OpenStreetMap pour les cartes, Nominatim pour la recherche de lieux
- Vitest (tests unitaires et tests avec base de données) et Playwright (parcours complets)

## Lancer le projet en local

Il te faut Node.js 24 et Docker (pour PostgreSQL).

```bash
cp .env.example .env          # puis adapte les valeurs si besoin
docker compose up -d db       # PostgreSQL, port publié par docker-compose.override.yml
npm ci
npm run db:deploy             # applique les migrations
npm run dev                   # http://localhost:3000
```

Sans `SMTP_HOST`, les emails ne partent pas : ils sont écrits dans le journal du serveur (ou en fichiers JSON dans `MAIL_OUTBOX_DIR` si tu la renseignes). C'est là que tu trouves le lien de confirmation d'un compte créé en local.

Pour avoir des jetons à scanner :

1. crée un compte sur le site ;
2. donne-lui le rôle admin : `npm run admin:promote -- ton@email` ;
3. dans l'espace admin (`/admin`), crée un lot de jetons et télécharge son PDF à imprimer.

## Tests et vérifications

```bash
npm run lint
npm run typecheck
npm test                      # unitaires, plus les tests avec base si DATABASE_URL est renseignée
npm run test:e2e              # parcours complets avec Playwright (build de production)
```

La CI (GitHub Actions) lance tout cela contre un vrai PostgreSQL sur chaque pull request et sur `main`, et vérifie que le schéma Prisma correspond aux migrations.

## Déploiement

L'application tourne dans deux conteneurs Docker : `app` (Next.js en mode `standalone`, avec un planificateur pour les tâches de nuit et le jeton du mois) et `db` (PostgreSQL). L'image, pour `linux/arm64` et `linux/arm/v7`, est construite et testée par GitHub Actions, puis publiée sur GitHub Container Registry.

Le guide pas à pas, pour un Raspberry Pi (64 bits de préférence, 32 bits possible) derrière un reverse proxy HTTPS, est dans [`docs/deploiement.md`](docs/deploiement.md). Il couvre aussi la sauvegarde nocturne de la base.

Aucun secret n'est versionné : mots de passe, clés et adresses vont uniquement dans un fichier `.env` ignoré par git (modèle : [`.env.example`](.env.example)).

## Documentation

- [`docs/conception.md`](docs/conception.md) : le document de conception complet (parcours, règles de gestion, modération, RGPD, écrans, modèle de données). Il fait foi.
- [`docs/maquettes/`](docs/maquettes/) : les maquettes des écrans.
- [`docs/deploiement.md`](docs/deploiement.md) : le déploiement.

Le code, les commentaires et les messages de commit sont en anglais ; l'interface est en français et en anglais.

## Licence

Ricochet est un logiciel libre, publié sous licence [AGPL-3.0](LICENSE). Si tu fais tourner une version modifiée accessible en ligne, tu dois en publier le code source.
