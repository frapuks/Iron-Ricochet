# Déployer Ricochet sur le Raspberry Pi

Ce guide est pour toi, le porteur du projet. L'image Docker est construite par GitHub Actions : on ne compile jamais sur le Pi.

## 1. Vérifier le système du Pi

```bash
dpkg --print-architecture   # arm64 = 64 bits, armhf = 32 bits
uname -m                    # aarch64, ou armv7l en 32 bits
cat /etc/os-release         # version du système
```

C'est `dpkg` qui compte : un système 32 bits peut afficher `aarch64` avec `uname -m`.

L'image existe pour les deux, sous le même nom : Docker prend la bonne tout seul. Le 64 bits reste **recommandé**. En 32 bits, il faut un processeur ARMv7 ou plus récent (Pi 2, 3 ou 4 ; pas le Pi 1 ni le premier Pi Zero) et Raspberry Pi OS 11 (Bullseye) ou 12 (Bookworm).

## 2. Installer Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # puis déconnecte-toi et reconnecte-toi
docker compose version
```

En 32 bits, Docker 28 est la dernière version publiée pour Raspberry Pi OS : elle suffit, mais elle ne recevra pas les versions suivantes. C'est une raison de plus de passer un jour en 64 bits (section 10).

Conseil : fais tourner la base sur un SSD (USB ou NVMe) plutôt que sur la carte SD, qui s'use vite avec les écritures de PostgreSQL.

## 3. L'image Docker

L'image `ghcr.io/frapuks/iron-ricochet` est publique : le Pi la télécharge sans se connecter à GitHub. Il n'y a rien à faire.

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
- `APP_URL` : l’adresse publique du site en https, **sans barre oblique à la fin** (par exemple `https://ricochet.ton-domaine.fr`, le sous-domaine choisi). Elle sert à fabriquer les QR codes imprimés : si elle est fausse, les jetons renvoient vers la mauvaise adresse. Une fois des jetons imprimés, elle ne doit plus changer : garde ce sous-domaine (et le domaine) aussi longtemps que des jetons circulent.
- `NOMINATIM_URL` : facultatif. Adresse du service de recherche de lieux (par défaut `https://nominatim.openstreetmap.org`, limité à 1 requête par seconde). Laisse vide pour garder la valeur par défaut.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` : le serveur d’envoi des emails (confirmation d’adresse, mot de passe oublié, changement d’email, alertes). Le fournisseur choisi est **Brevo** (c’est lui que nomme la politique de confidentialité) :
  1. Crée un compte gratuit sur brevo.com.
  2. Dans « Expéditeurs, domaines et IP dédiées », authentifie ton domaine : Brevo donne des enregistrements DNS (code Brevo, DKIM, DMARC) à ajouter chez ton registraire. Sans eux, les emails finissent dans les indésirables.
  3. Dans « SMTP & API », onglet SMTP, crée une clé SMTP.
  4. Dans `.env` : `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USER` = l’identifiant affiché dans cet onglet (une adresse en `@smtp-brevo.com`), `SMTP_PASSWORD` = la clé SMTP, `SMTP_FROM` = une adresse de ton domaine **où tu reçois vraiment les emails** (l’email « email changé » dit « réponds à cet email »), par exemple `SMTP_FROM="Ricochet <ricochet@ton-domaine.fr>"`.

  Sans SMTP, aucun email ne part : l’app l’écrit seulement dans les logs, sans le lien. Les personnes ne peuvent alors ni confirmer leur adresse ni réinitialiser leur mot de passe : en production, renseigne-les.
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
- Tous les jours à 4 h 30, le planificateur efface ce qui a expiré : les liens d’email, les sessions, les compteurs anti-abus, les notifications de plus de 365 jours, les signalements décidés depuis plus d’un an et les décisions du journal de modération de plus de 3 ans. Ce sont les durées annoncées par la politique de confidentialité : pour en changer une, change la constante dans `src/server/purge.ts` : le texte suit tout seul, tant que la durée reste un nombre entier d'années (sinon, adapte aussi `src/legal/constants.ts`).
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

Le reste du texte est complet. Il nomme Brevo (emails) et Backblaze B2, région Union européenne (sauvegardes), et annonce 14 jours pour les sauvegardes et pour les journaux du reverse proxy (sections 7 et 9) : si tu changes de fournisseur ou de durée, change le texte dans `src/legal/fr.ts`, `src/legal/en.ts` et `src/legal/constants.ts`, et mets à jour `LEGAL_UPDATED`.

## Avant l’ouverture

Dans cet ordre :

1. Choisis le sous-domaine, puis déploie sur le Pi, avec HTTPS.
2. Renseigne `APP_URL`, puis `SMTP_*` avec Brevo (section 4), avec un `SMTP_FROM` qui **accepte les réponses** (l’email « email changé » dit « réponds à cet email »).
3. Renseigne `CONTACT_EMAIL`, `LEGAL_PUBLISHER`, `LEGAL_ADDRESS` et `LEGAL_HOST` : les pages légales ne doivent plus afficher aucun « [à compléter] ».
4. Génère les clés VAPID et teste une vraie notification push.
5. Imprime une feuille et scanne un QR code avec un téléphone.
6. Promeus un admin.
7. Configure la sauvegarde vers Backblaze B2 (section 7) et vérifie que le script répond `0`.
8. Vérifie que les journaux du reverse proxy sont gardés 14 jours, et mets en place son `limit_req` (section 9).
9. **Teste quelques vrais jetons avec des proches avant d’ouvrir** (conception, section 15).
10. Le jeton du mois n’apparaît qu’une fois qu’un passage avec consentement existe (au prochain passage de 0 h 05).

## 6. Mettre à jour

C'est la même commande :

```bash
cd ~/ricochet
docker compose pull && docker compose up -d
```

Chaque version fusionnée sur `main` (une fois la CI verte) produit une nouvelle image `latest`, aussi taguée `sha-<court>`. Pour figer une version précise, mets `IMAGE_TAG=sha-abc1234` dans `.env`.

Au démarrage, l'app applique elle-même les migrations de la base qui manquent (`scripts/migrate.mjs`). Si l'une échoue, elle est annulée en entier et l'app ne démarre pas : l'erreur est dans `docker compose logs app`.

## 7. Sauvegarde nocturne

Le script `scripts/backup-db.sh` fait un `pg_dump` dans `BACKUP_DIR`, copie le fichier hors du Pi avec `rclone`, puis garde `BACKUP_KEEP_DAYS` jours de sauvegardes (14 par défaut) **sur le Pi comme sur la copie** : il efface lui-même les plus anciennes des deux côtés. La politique de confidentialité annonce ces 14 jours.

La copie hors du Pi va chez **Backblaze B2**, dans sa région Union européenne (gratuit sous 10 Go) :

1. Crée un compte sur backblaze.com et choisis la région **EU Central** à l’inscription : la région est fixée par compte, on ne peut pas la changer ensuite.
2. Crée un bucket **privé** (par exemple `ricochet-backups-<quelque chose d’unique>`), avec « Default Encryption » **activé** : la politique de confidentialité dit que la copie est chiffrée. Dans « Lifecycle Settings », choisis « Keep only the last version of the file ».
3. Dans « Application Keys », crée une clé limitée à ce bucket, en lecture et écriture. Note le `keyID` et l’`applicationKey` (affichée une seule fois).
4. Sur le Pi : `sudo apt install rclone`, puis `rclone config` : nouveau remote nommé `b2`, type `b2`, `account` = le keyID, `key` = l’applicationKey, `hard_delete` = `true`. Les clés restent dans la configuration rclone du Pi, jamais dans le dépôt.
5. Dans `.env` : `BACKUP_RCLONE_REMOTE=b2:ricochet-backups-<…>` (le nom de ton bucket).
6. Teste à la main : `~/ricochet/scripts/backup-db.sh; echo $?`. Code `0` : tout va bien. Code `2` : la sauvegarde existe sur le Pi mais il n'y a pas de copie hors du Pi (`BACKUP_RCLONE_REMOTE` vide). Code `3` : la copie est faite, mais les anciennes n'ont pas pu être effacées chez Backblaze (souvent une clé sans le droit de supprimer) : elles s'accumulent, et la promesse des 14 jours n'est plus tenue. Regarde le journal de temps en temps.
7. Ajoute la ligne cron (`crontab -e`) :

```cron
30 3 * * * /home/pi/ricochet/scripts/backup-db.sh >> /var/log/ricochet-backup.log 2>&1
```

Adapte le chemin. Si `/var/log/ricochet-backup.log` n'est pas modifiable par ton utilisateur, crée-le d'abord avec `sudo touch` puis `sudo chown $USER`.

## 8. Restaurer une sauvegarde

```bash
cd ~/ricochet
docker compose stop app
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < backups/ricochet-AAAA-MM-JJ.dump
docker compose up -d
```

Si le fichier est sur un autre support, récupère-le d'abord avec `rclone copy b2:ricochet-backups-<…>/ricochet-AAAA-MM-JJ.dump backups/`.

## 9. Le reverse proxy : journaux et limites par IP

### Journaux d’accès : 14 jours

La politique de confidentialité annonce que le reverse proxy garde ses journaux techniques (adresse IP, page demandée, date et navigateur) **14 jours**. Vérifie que c’est vrai. Avec nginx sur Raspberry Pi OS :

```bash
grep -rn "access_log" /etc/nginx/        # où vont les journaux (souvent /var/log/nginx/access.log)
cat /etc/logrotate.d/nginx               # la rotation
```

Dans `/etc/logrotate.d/nginx`, il faut `daily` et `rotate 14` (c’est le réglage par défaut de Debian). Si tu vois autre chose, par exemple `weekly` et `rotate 52`, corrige ces deux lignes avec `sudo nano /etc/logrotate.d/nginx`. Si ton proxy n’est pas nginx (Caddy, Traefik…), règle l’équivalent, ou change la durée dans `src/legal/constants.ts` (`proxyLogDays`).

### Limiter les requêtes par IP (recommandé)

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

## 10. Passer le Pi de 32 à 64 bits

Les fichiers de PostgreSQL ne sont **pas compatibles** entre 32 et 64 bits : ne recopie jamais le volume `db-data`, passe par une sauvegarde.

1. Arrête l'app pour que plus rien ne change : `docker compose stop app`.
2. Lance `scripts/backup-db.sh`, puis copie le fichier `.dump` et le `.env` hors du Pi. Le `.env` contient des secrets : garde-le en lieu sûr.
3. Sauvegarde aussi le reste du Pi : reverse proxy, certificats, configuration rclone, crontab et autres services.
4. Installe Raspberry Pi OS 64 bits sur **une autre** carte SD ou un SSD. Garde l'ancienne telle quelle pour pouvoir revenir en arrière.
5. Refais les sections 2 et 4, avec le même `.env`, puis démarre seulement la base : `docker compose up -d db`.
6. Restaure la sauvegarde (section 8) : sa dernière commande démarre aussi l'app.
7. Remets la crontab et la configuration rclone (section 7), puis vérifie le site.
