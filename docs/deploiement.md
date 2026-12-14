# Déployer Ricochet sur le Raspberry Pi

Ce guide est pour toi, le porteur du projet. L'image Docker est construite par GitHub Actions : on ne compile jamais sur le Pi.

## 1. Vérifier que le Pi est en 64 bits

```bash
uname -m                    # doit afficher : aarch64
dpkg --print-architecture   # doit afficher : arm64
```

Si tu vois `armv7l` ou `armhf`, le système est en 32 bits : il faut réinstaller un Raspberry Pi OS 64 bits.

## 2. Installer Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # puis déconnecte-toi et reconnecte-toi
docker compose version
```

Conseil : fais tourner la base sur un SSD (USB ou NVMe) plutôt que sur la carte SD, qui s'use vite avec les écritures de PostgreSQL.

## 3. Se connecter à GHCR

Tant que le dépôt est privé, l'image aussi : il faut un jeton GitHub pour la télécharger.

1. Sur GitHub : Settings > Developer settings > Personal access tokens, crée un jeton (classic) avec **uniquement** la permission `read:packages`.
2. Sur le Pi :

```bash
echo "TON_JETON" | docker login ghcr.io -u frapuks --password-stdin
```

Quand le dépôt sera public, cette étape ne sera plus nécessaire.

## 4. Copier les fichiers sur le Pi

Crée un dossier, par exemple `~/ricochet`, et copie dedans **uniquement** :

- `docker-compose.yml`
- `.env.example` (pour créer ton `.env`)
- `scripts/backup-db.sh` (dans `~/ricochet/scripts/`, puis `chmod +x scripts/backup-db.sh`)

Ne copie **jamais** `docker-compose.override.yml` : c'est un fichier pour le développement, il ouvre le port de la base sur le réseau. Docker Compose le charge tout seul s'il est présent à côté.

Crée ensuite le fichier `.env` à partir de `.env.example` (`cp .env.example .env`). Sur le Pi, `DB_PORT` et `DATABASE_URL` ne servent pas : Docker Compose construit lui-même l'adresse de la base pour l'app. Il te faut : `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `APP_PORT`, `APP_URL`, `IMAGE_TAG`, les variables `SMTP_*`, les variables `BACKUP_*` et les variables des pages légales (`LEGAL_*`, `CONTACT_EMAIL`).


```bash
cd ~/ricochet
nano .env
```

À renseigner :

- `POSTGRES_USER`, `POSTGRES_DB` : tu peux garder `ricochet`.
- `POSTGRES_PASSWORD` : un mot de passe fort, avec **seulement des lettres et des chiffres** (il est placé dans une URL). Par exemple : `openssl rand -hex 24`.
- `APP_PORT` : le port choisi pour le site sur le Pi.
- `APP_URL` : l’adresse publique du site en https, **sans barre oblique à la fin** (par exemple `https://ricochet.exemple.fr`). Elle sert à fabriquer les QR codes imprimés : si elle est fausse, les jetons renvoient vers la mauvaise adresse.
- `NOMINATIM_URL` : facultatif. Adresse du service de recherche de lieux (par défaut `https://nominatim.openstreetmap.org`, limité à 1 requête par seconde). Laisse vide pour garder la valeur par défaut.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` : le serveur d’envoi des emails (confirmation d’adresse, mot de passe oublié, changement d’email). Brevo ou un autre fournisseur SMTP convient : `SMTP_PORT=587` (STARTTLS) ou `465` (TLS direct), `SMTP_USER` et `SMTP_PASSWORD` fournis par le service, `SMTP_FROM` une adresse que le fournisseur t’autorise à utiliser. Sans SMTP, aucun email ne part : l’app l’écrit seulement dans les logs, sans le lien. Les personnes ne peuvent alors ni confirmer leur adresse ni réinitialiser leur mot de passe : en production, renseigne-les.
- `BACKUP_DIR`, `BACKUP_KEEP_DAYS`, `BACKUP_RCLONE_REMOTE` : voir la section sauvegarde.

Le site doit être servi derrière ton reverse proxy HTTPS existant. Ce proxy doit transmettre les en-têtes `Host` et `X-Forwarded-Host` (les actions serveur de Next.js comparent l'origine de la requête à l'hôte, et le HTTPS sera nécessaire pour les notifications Web Push). Si le proxy tourne sur le Pi lui-même, mets `APP_BIND=127.0.0.1` dans `.env` : le port de l'app n'est alors plus joignable depuis le réseau, seulement depuis le Pi.

Le scanner de QR code utilise la caméra, que les navigateurs bloquent hors HTTPS. Sans HTTPS, la page propose de saisir le code à la main à la place. La géolocalisation (position proposée par défaut pour le lieu d'un passage) est bloquée de la même façon hors HTTPS : sans elle, la personne cherche une ville à la main.

Le fichier `.env` ne doit jamais être envoyé sur GitHub.

## 5. Démarrer

```bash
cd ~/ricochet
docker compose pull && docker compose up -d
docker compose ps
```

Le conteneur `app` attend que la base soit prête, applique les migrations, puis démarre. Teste : `curl http://localhost:APP_PORT/api/health` doit répondre `{"status":"ok"}`.

L’appli refuse de démarrer sur une configuration invalide (`SMTP_HOST` sans `SMTP_FROM`, `CONTACT_EMAIL` qui n’est pas une adresse, `APP_URL` absent ou qui n’est pas une adresse http ou https) : `docker compose logs app` indique la variable fautive, sur une ligne `[config] …`. Les réglages incomplets mais permis (clés VAPID partielles, pas de `SMTP_HOST`) sont seulement signalés par un avertissement `[config]`.

### Espace admin et impression des jetons

L’admin est réservé aux comptes qui ont le rôle ADMIN. Pour t’en donner un, crée d’abord ton compte sur le site, comme n’importe qui. Puis, au choix :

- depuis une machine qui peut joindre la base : `npm run admin:promote -- toi@exemple.fr` ;
- ou, sur le Pi, depuis le dossier de `docker-compose.yml` (les variables sont lues dans le conteneur `db`, pas dans ton shell) :

  ```bash
  echo "UPDATE users SET role='ADMIN' WHERE email='toi@exemple.fr';" | docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
  ```

  La commande doit répondre `UPDATE 1`.

Ensuite, connecte-toi et ouvre `<APP_URL>/admin` (un compte sans le rôle ADMIN reçoit une page introuvable). L’admin s’ouvre sur « Signalements » et propose quatre onglets : « Signalements » (la file à traiter), « Jetons » (recherche d’un jeton, création d’un lot et PDF), « Utilisateurs » et « Journal » (toutes les décisions de modération). Pour imprimer, va dans « Jetons », crée un lot puis télécharge son PDF.

Avant d’imprimer un grand lot, imprime une seule feuille du PDF et scanne un QR code avec un vrai téléphone : tu dois arriver sur la bonne page du jeton.

### Planificateur

Le conteneur `app` embarque un planificateur : il n’y a rien à installer ni à configurer en plus.

- Tous les jours à 8 h (heure de Paris), chaque admin reçoit un email quand des signalements attendent une décision. Sans signalement en attente, aucun email n’est envoyé.
- Tous les jours à 4 h 30, le planificateur efface ce qui a expiré : les liens d’email, les sessions, et les notifications de plus de 365 jours.
- Pour l’éteindre, mets `SCHEDULER_DISABLED=1` dans le `.env`.
- Un redémarrage n’envoie jamais l’email deux fois : chaque exécution est notée dans la table `job_runs`.
- Tous les jours à 0 h 05, le planificateur choisit le « jeton du mois » dès que le mois en cours n’en a pas et qu’un jeton éligible existe (un passage avec consentement). Relancé le même jour, il ne choisit rien de plus.

### Notifications push

Les notifications sur le téléphone passent par le Web Push. Sans clés, le site fonctionne : les réglages « Notification » restent cachés et seules les alertes par email partent.

- Le Web Push exige **HTTPS** : il ne marche pas en `http://` simple (sauf sur `localhost`).
- Génère les clés **une seule fois**, sur ton poste de développement : `npx web-push generate-vapid-keys`.
- Mets-les dans le `.env` du Pi, sans jamais les versionner : `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` et `VAPID_SUBJECT` (une adresse `mailto:` ou l'adresse du site).
- Changer les clés désactive tous les appareils déjà inscrits : chaque personne doit réactiver les notifications depuis « Mon compte ».
- Vérification à faire après chaque déploiement : sur un premier téléphone, active « Notification » pour un jeton. Depuis un deuxième téléphone, réclame ce jeton : le premier téléphone doit sonner.

### Pages légales et contact

Les mentions légales (`/legal`), la politique de confidentialité (`/privacy`) et les conditions d’utilisation (`/terms`) affichent ton identité d’éditeur. Elle vient du `.env` du Pi, jamais du dépôt GitHub, pour que ton adresse n’entre pas dans l’historique public :

- `LEGAL_PUBLISHER` : ton nom (l’éditeur, aussi directeur de la publication) ;
- `LEGAL_ADDRESS` : ton adresse postale ;
- `LEGAL_HOST` : le nom et l’adresse de l’hébergeur (avec le Pi chez toi, c’est toi : reprends ton nom et ton adresse) ;
- `CONTACT_EMAIL` : l’adresse de contact. Quand elle est renseignée, l’accueil affiche un lien « Contact » et les pages légales l’indiquent. Elle doit être une adresse email valide.

Mets entre guillemets une valeur qui contient des espaces ou un `#` (par exemple `LEGAL_ADDRESS="12 rue X, 68000 Colmar"`). Une variable vide affiche « [à compléter] » sur les pages légales.

Les autres trous sont dans le code, à remplir dans `src/legal/fr.ts` et `src/legal/en.ts` (recherche `TO_FILL`) : le nom du fournisseur d’emails, les journaux du reverse proxy, et les durées de conservation des signalements, du journal de modération et des sauvegardes. Change aussi `LEGAL_UPDATED` dans `src/legal/constants.ts` à chaque modification du texte.

## Avant l’ouverture

Dans cet ordre :

1. Déploie sur le Pi, avec HTTPS.
2. Renseigne `APP_URL`, puis `SMTP_*`, avec un `SMTP_FROM` qui **accepte les réponses** (l’email « email changé » dit « réponds à cet email »).
3. Renseigne `CONTACT_EMAIL`, `LEGAL_PUBLISHER`, `LEGAL_ADDRESS` et `LEGAL_HOST`.
4. Remplace les `[à compléter]` restants dans `src/legal/fr.ts` et `src/legal/en.ts` : durées de conservation des signalements, du journal de modération et des sauvegardes, et nom du fournisseur d’emails.
5. Génère les clés VAPID et teste une vraie notification push.
6. Imprime une feuille et scanne un QR code avec un téléphone.
7. Promeus un admin.
8. Choisis la destination de la sauvegarde (`BACKUP_RCLONE_REMOTE`).
9. Mets en place le `limit_req` de nginx.
10. **Teste quelques vrais jetons avec des proches avant d’ouvrir** (conception, section 15).
11. Le jeton du mois n’apparaît qu’une fois qu’un passage avec consentement existe (au prochain passage de 0 h 05).

## 6. Mettre à jour

C'est la même commande :

```bash
cd ~/ricochet
docker compose pull && docker compose up -d
```

Chaque version fusionnée sur `main` (une fois la CI verte) produit une nouvelle image `latest`, aussi taguée `sha-<court>`. Pour figer une version précise, mets `IMAGE_TAG=sha-abc1234` dans `.env`.

## 7. Sauvegarde nocturne

Le script `scripts/backup-db.sh` fait un `pg_dump` dans `BACKUP_DIR`, garde `BACKUP_KEEP_DAYS` jours de sauvegardes, puis copie le fichier hors du Pi avec `rclone`.

1. Installe et configure rclone : `sudo apt install rclone && rclone config` (crée un remote, par exemple `monremote`).
2. Dans `.env`, mets par exemple `BACKUP_RCLONE_REMOTE=monremote:ricochet-backups`.
3. Teste à la main : `~/ricochet/scripts/backup-db.sh; echo $?`. Code `0` : tout va bien. Code `2` : la sauvegarde existe sur le Pi mais il n'y a pas de copie hors du Pi (`BACKUP_RCLONE_REMOTE` vide).
4. Ajoute la ligne cron (`crontab -e`) :

```cron
30 3 * * * /home/pi/ricochet/scripts/backup-db.sh >> /var/log/ricochet-backup.log 2>&1
```

Le script ne supprime pas les anciennes copies sur le remote : fais le ménage toi-même de temps en temps (ou configure une règle de conservation chez le fournisseur).

Adapte le chemin. Si `/var/log/ricochet-backup.log` n'est pas modifiable par ton utilisateur, crée-le d'abord avec `sudo touch` puis `sudo chown $USER`.

## 8. Restaurer une sauvegarde

```bash
cd ~/ricochet
docker compose stop app
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < backups/ricochet-AAAA-MM-JJ.dump
docker compose up -d
```

Si le fichier est sur un autre support, récupère-le d'abord avec `rclone copy monremote:ricochet-backups/ricochet-AAAA-MM-JJ.dump backups/`.

## 9. Limiter les requêtes par IP (recommandé)

L'appli limite par appareil les identifiants introuvables (10 par heure) et les essais de connexion (`/login`), mais un client qui refuse les cookies (curl, robot) est vu comme un nouvel appareil à chaque requête. Pour freiner ces clients, limite le débit par adresse IP dans le reverse proxy placé devant le Pi, en particulier sur `/login` (connexion, inscription) et `/login/forgot` (mot de passe oublié). L'appli elle-même ne stocke aucune adresse IP. Elle limite aussi par appareil les recherches de lieux (`/api/places/*` : 30 requêtes par minute, puis réponse 429).

Exemple nginx (à adapter à ta configuration). Les actions serveur de Next.js sont des requêtes POST ; une clé vide n'est pas limitée, donc seuls les POST comptent dans les zones `ricochet_post` et `ricochet_auth` :

```nginx
# dans le bloc http { }
map $request_method $post_limit_key {
    default "";
    POST    $binary_remote_addr;
}
limit_req_zone $binary_remote_addr zone=ricochet_pages:10m rate=30r/m;
limit_req_zone $post_limit_key     zone=ricochet_post:10m  rate=10r/m;
limit_req_zone $post_limit_key     zone=ricochet_auth:10m  rate=5r/m;

# dans le bloc server { }
location /j/ {
    limit_req zone=ricochet_pages burst=10 nodelay;
    proxy_pass http://127.0.0.1:APP_PORT;
}

# /login et /login/forgot : connexion, inscription et mot de passe oublié
location /login {
    limit_req zone=ricochet_auth burst=5 nodelay;
    proxy_pass http://127.0.0.1:APP_PORT;
}

location / {
    limit_req zone=ricochet_post burst=5 nodelay;
    proxy_pass http://127.0.0.1:APP_PORT;
}
```
