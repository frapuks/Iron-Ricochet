# Chaîne de bonnes actions : document de conception

> Nom : **Ricochet**
> Version du document : 1.19, 29 novembre 2026
> Statut : conception fonctionnelle, avant développement

---

## 1. Vision

Une application web qui formalise les bonnes actions faites dans la vraie vie et incite à créer des **chaînes de bonnes actions**.

Quand on fait une bonne action, on donne un **jeton physique** à la personne aidée. Son but est de le transmettre à son tour en faisant une autre bonne action. Chaque jeton porte un QR code et un identifiant qui permettent d'enregistrer son passage sur le site et de suivre son voyage.

### Principe fondateur

**PAS DE GAIN, PAS DE TRICHE : rien n'est à gagner.**

Conséquences directes sur la conception :

- Aucun classement, score, badge ou compteur personnel mis en avant.
- On valorise des **histoires**, pas des chiffres.
- La sécurité anti-fraude reste légère : comme il n'y a rien à gagner, il n'y a pas d'intérêt à tricher. La modération admin suffit pour les rares abus.

---

## 2. Glossaire

| Terme | Définition |
| --- | --- |
| Jeton | Objet physique unique portant un QR code et un identifiant |
| Identifiant du jeton | Code de 12 caractères en 3 blocs de 4 (ex. `4F7K-2QXM-H8TB`) imprimé sur le jeton |
| Détenteur actuel | Dernière personne ayant réclamé le jeton |
| Ancien détenteur | Personne ayant possédé le jeton à un moment donné |
| Passage | Transfert d'un jeton d'un détenteur à un autre |
| Récit | Texte décrivant la bonne action liée à un passage (photos en V2) |
| Pseudo | Nom affiché par une personne qui utilise le site sans compte |
| Historique | Liste chronologique des passages d'un jeton, avec carte |

---

## 3. Rôles

| Rôle | Description |
| --- | --- |
| Visiteur | N'a pas de jeton, pas de compte. Voit la page d'accueil et le jeton du mois |
| Scanneur | A scanné ou saisi l'identifiant d'un jeton. Consultation ponctuelle de son historique |
| Détenteur sans compte | A réclamé un jeton avec un simple pseudo |
| Utilisateur connecté | A un compte (email + mot de passe) et retrouve tous ses jetons |
| Admin | Modère les contenus et les comptes |

---

## 4. Le jeton physique

### Design

- **Pile** : QR code pointant vers `https://<domaine>/j/<identifiant>`
- **Face** : adresse du site et identifiant du jeton

### Règles

- Chaque jeton a un identifiant unique de **12 caractères, en 3 blocs de 4 séparés par un tiret** (ex. `4F7K-2QXM-H8TB`).
- Les caractères sont tirés au hasard, sans caractères ambigus (`0/O`, `1/I/L`) : il est impossible de deviner un identifiant valide.
- À la saisie, les tirets et les majuscules sont facultatifs : `4f7k2qxmh8tb` est accepté. Le champ montre 3 groupes de 4 cases séparés par des tirets, comme un code de vérification : chaque caractère tapé remplit la case suivante, en majuscule ; coller l'identifiant ou le lien du jeton remplit toutes les cases. Le bouton s'active dès que les 12 cases sont remplies, même avec un caractère qui n'existe pas dans les identifiants : la recherche répond alors « Aucun jeton ne porte cet identifiant », pour que le site ne paraisse pas bloqué.
- **Limite de tentatives** : 10 identifiants introuvables par heure et par appareil. Au-delà, la saisie est bloquée jusqu'à l'heure suivante.
- Pas de code caché : **scanner le QR code ou saisir l'identifiant suffit** pour consulter et réclamer le jeton.
- **V1** : seuls les jetons fabriqués par l'équipe existent. Ils sont créés en lots depuis l'interface admin.
- **V2** : chacun pourra générer un code et fabriquer son propre jeton, ou en commander un.

---

## 5. Parcours principaux

### 5.1 Lancer une chaîne (premier passage)

1. Un jeton neuf est scanné pour la première fois : la page indique **« Ce jeton n'a pas encore voyagé »**.
2. Un bouton **« Lancer la chaîne »** permet de devenir le premier détenteur.
3. Le premier détenteur écrit un **récit d'origine** : pourquoi il lance cette chaîne, ce qu'il espère (mêmes règles que les autres récits : texte et lieu obligatoires).
4. Il donne ensuite le jeton lors de sa première bonne action.

### 5.2 Faire une bonne action et donner le jeton (vie réelle)

1. Je fais une bonne action pour quelqu'un.
2. Je lui donne le jeton et lui explique le principe.

### 5.3 Scanner un jeton

1. La personne scanne le QR code (appareil photo du téléphone) ou saisit l'identifiant sur le site.
2. La page du jeton affiche :
   - l'identifiant du jeton ;
   - le nom (pseudo) du détenteur enregistré ;
   - l'historique complet : carte du voyage, récits ;
   - un bouton **« Je viens de recevoir ce jeton »**.
3. Sans réclamation, cette consultation est **ponctuelle** : la personne ne pourra pas revenir sur l'historique plus tard depuis son compte.

### 5.4 Réclamer le jeton (nouveau détenteur)

Règles :

- Le bouton « Je viens de recevoir ce jeton » n'apparaît **que lorsque la page est ouverte par un scan du QR code ou la saisie de l'identifiant**, c'est-à-dire quand on a le jeton physiquement en main. Il n'apparaît jamais quand on arrive depuis « Mes jetons », une notification, un lien partagé ou le jeton du mois. On évite ainsi les réclamations par erreur ou par réflexe. Technique : le QR code imprimé pointe vers une adresse marquée (ex. `/j/<identifiant>?scan=1`), le scanner intégré et la saisie de l'identifiant ajoutent le même marqueur, et les liens internes du site n'en ont pas.
- Le **détenteur actuel** ne voit jamais ce bouton : on ne peut pas réclamer son propre jeton.
- Un **ancien détenteur** peut recevoir le jeton à nouveau (la chaîne peut faire des boucles), mais seulement en le scannant après l'avoir reçu.
- Pas de délai minimum entre deux passages.

Étapes :

1. Clic sur « Je viens de recevoir ce jeton ».
2. Choix de l'identité :
   - se connecter à son compte ;
   - créer un compte ;
   - continuer avec un simple pseudo.
3. Formulaire du récit :
   - type de passage : bonne action (V1) ; don simple et dépôt (V2) ;
   - description de la bonne action reçue (**obligatoire**) ;
   - date (aujourd'hui par défaut, modifiable) ;
   - lieu (**obligatoire**, voir règles de géolocalisation) ;
   - case **« J'accepte que ce récit puisse être publié si ce jeton est tiré comme jeton du mois »** (décochée par défaut) ;
   - case obligatoire **« J'ai 15 ans ou plus, ou l'accord d'un parent »** pour qui publie avec un simple pseudo ; un compte connecté ne la voit pas, l'âge ayant été confirmé à l'inscription.
4. Validation : le jeton passe au nouveau détenteur.
5. Si la personne a utilisé un pseudo : proposition immédiate de créer un compte pour retrouver ce jeton plus tard.

### 5.5 Le récit du donneur

Les deux personnes peuvent raconter le passage :

- le **receveur** écrit son récit en réclamant le jeton (parcours 5.4) ;
- le **donneur** (devenu ancien détenteur) peut ajouter sa version sur le même passage, depuis son compte ou depuis le navigateur qui a servi à réclamer le jeton.

Les deux récits sont affichés côte à côte dans l'historique.

Un donneur sans compte qui a changé de téléphone ou de navigateur **ne peut plus** ajouter sa version : c'est la même règle que pour le pseudo (voir 6.2). On l'incite à créer un compte au moment où il réclame le jeton.

### 5.6 Suivre ses jetons (utilisateur connecté)

- Liste des jetons passés entre ses mains, détenus ou non.
- Pour chacun : sa propre carte du voyage et son historique complet, mis à jour.
- Accès permanent à l'historique de tout jeton dont on a été détenteur.
- Pour chaque jeton, activation des alertes de nouveau passage (voir 6.8).

---

## 6. Règles de gestion

### 6.1 Visibilité des historiques

| Qui | Accès à l'historique d'un jeton |
| --- | --- |
| Personne qui scanne le jeton | Consultation ponctuelle, au moment du scan |
| Détenteur actuel ou ancien | Accès permanent, peut suivre l'évolution |
| Personne n'ayant jamais eu le jeton | Aucun accès (hors jeton du mois) |
| Admin | Accès permanent à tous les jetons, en lecture seule (lien vers la fiche de modération) |
| Tout le monde | Jeton du mois, uniquement les passages dont l'auteur a consenti |

> Limite connue : le QR code étant une URL fixe, une personne qui a photographié le QR code peut le rescanner. C'est acceptable vu le principe « rien à gagner ».

### 6.2 Pseudo et utilisation sans compte

- Un pseudo est **un simple nom affiché**, il n'est pas réservé : deux personnes peuvent avoir le même.
- Juste après l'enregistrement, on propose de créer un compte pour rattacher ce passage.
- L'enregistrement est mémorisé dans le navigateur. **Rattachement uniquement depuis ce même navigateur** : lors d'une création de compte ou d'une connexion, on propose de rattacher tous les passages qu'il a mémorisés.
- Si la personne ne crée jamais de compte, l'enregistrement reste **orphelin définitivement** : personne ne pourra en revendiquer la propriété plus tard.

### 6.3 Géolocalisation

- Le lieu est **obligatoire** : chaque passage apparaît sur la carte du voyage.
- Deux précisions possibles :
  - **point précis** (sélectionné par défaut), placé à partir de la position du téléphone ;
  - ville seulement.
- Le point est **toujours déplaçable** sur la carte : pour rester discret, on peut le placer ailleurs (autre rue, autre quartier).
- Si la personne refuse l'accès à sa position, elle place le point à la main ou cherche une ville.

### 6.4 Jeton du mois

- Chaque mois, un jeton est tiré au hasard et son historique devient public (tirage par une tâche quotidienne à 00:05, dès que le mois n'en a pas encore : en général le 1er).
- Le tirage et la publication sont **entièrement automatiques**, sans validation admin. Seuls les jetons ayant au moins un passage avec consentement peuvent être tirés.
- Les contenus masqués par la modération restent masqués sur le jeton du mois.
- La page est mise à jour en direct pendant le mois ; il n'y a pas d'archives des mois précédents.
- Consentement **opt-in, passage par passage**, recueilli à l'enregistrement.
- Les passages sans consentement apparaissent sans récit (ex. « Une bonne action à Colmar, le 12 mars »).

### 6.5 Modération

#### Signaler un contenu

- Un bouton **« Signaler »** est présent sur chaque récit (et chaque photo en V2), et donc sur le pseudo de son auteur, pour toute personne qui peut les voir, **avec ou sans compte** (y compris lors d'une consultation ponctuelle par scan).
- Motifs proposés :
  - contenu inapproprié ;
  - pseudo inapproprié ;
  - **« Ce récit me concerne »** (nom, lieu, information personnelle ; en V2 : « J'apparais sur cette photo ») ;
  - réclamation abusive (quelqu'un a enregistré le jeton sans l'avoir reçu) ;
  - autre.
- Un champ **« Explication » obligatoire**, quel que soit le motif : on ne peut pas envoyer un signalement sans expliquer pourquoi (10 caractères minimum, 1000 maximum).
- **5 signalements maximum par personne et par jour**, pour éviter les abus.

#### Automatismes

- Le motif « Ce récit me concerne » **masque le contenu immédiatement**, avant même la revue admin : on protège d'abord, on vérifie ensuite.
- Le motif « Contenu inapproprié » masque automatiquement le contenu à partir de **3 signalements de personnes différentes**.
- Celui qui signale est prévenu par email de la décision.
- Les admins reçoivent un **email récapitulatif quotidien** s'il y a des signalements en attente.
- L'auteur d'un contenu masqué est prévenu par email s'il a un compte.

#### File de modération (espace admin)

Les signalements ouverts sont listés, ceux déjà masqués automatiquement en premier. Chaque fiche affiche :

- **Le contenu signalé** : récit (ou photo en V2), jeton concerné, passage.
- **L'auteur du contenu** :
  - compte ou pseudo ;
  - son lien avec le jeton : détenteur actuel ou ancien détenteur, donneur ou receveur du passage ;
  - nombre de contenus publiés ;
  - l'historique des signalements reçus sur ses contenus : nombre, motifs, dates, et décisions prises (rejetés, masqués, supprimés) ;
  - les passages qu'il a réclamés et qui ont été marqués comme contestés.
- **Le signalement** : motif, explication, date, nombre total de signalements sur ce contenu.
- **Celui qui signale** :
  - compte ou pseudo, et email (toujours présent) ;
  - son lien avec le jeton : détenteur actuel, ancien détenteur, personne impliquée dans le passage signalé, ou simple consultation par scan ;
  - l'historique de ses signalements : nombre, dates, et décisions prises (acceptés ou rejetés).

#### Actions de l'admin

- **Rejeter** : le signalement n'est pas fondé, le contenu redevient visible.
- **Masquer** : le contenu disparaît, mais le passage reste visible (la chaîne n'est pas cassée).
- **Supprimer** : le contenu est supprimé définitivement (ex. contenu illégal). Pour une version du donneur, celui-ci ne peut plus en ajouter une autre sur ce passage ; de même s'il supprime lui-même sa version pendant qu'elle est masquée (sinon supprimer puis republier annulerait la modération).
- **Marquer le passage comme contesté** : pour une réclamation abusive, le passage est signalé comme « contesté » dans l'historique et son contenu est masqué. On ne peut pas forcer quelqu'un à rendre un jeton physique : le passage reste visible dans l'historique, mais ne compte plus dans la chaîne. Son auteur n'est ni détenteur actuel ni ancien détenteur (pas d'accès au voyage, pas d'alertes, pas de version du donneur), et le détenteur d'avant redevient détenteur actuel. La personne qui a réellement le jeton le réclame en le scannant : son passage part du détenteur d'avant, et sa date peut précéder celle du passage contesté. Le passage contesté n'est compté ni dans le résumé ni sur la carte.
- **Remplacer le pseudo** : pour un pseudo inapproprié, le pseudo est remplacé par « Pseudo masqué » sur tous les passages concernés. Si la personne a un compte, elle est invitée à en choisir un nouveau.
- **Supprimer un compte** : en cas d'abus répétés. Tous les récits de la personne sont supprimés ; ses passages restent dans la chaîne sous la mention « Un détenteur anonyme ».

#### Garde-fous

- Un **journal de modération** garde la trace de chaque décision (admin, action, date).
- L'admin peut toujours rétablir un contenu masqué.
- Délai de traitement visé : 72 h, indiqué dans les mentions légales.
- V2 : permettre à l'auteur d'un contenu de contester un masquage.

### 6.6 Photos (V2)

Les photos ne sont **pas proposées en V1**, mais la V1 prépare le terrain :

- le modèle de données contient déjà la table `Photo` et les signalements acceptent le type « photo » ;
- l'affichage d'un récit prévoit l'emplacement des photos ;
- le choix du stockage (compatible S3, en Europe) est fait dès le départ.

Règles prévues pour la V2 :

- 3 photos maximum par récit.
- Redimensionnement automatique et suppression systématique des métadonnées GPS (EXIF) à l'upload.
- Case de consentement du jeton du mois étendue aux photos ; si des photos sont ajoutées à un ancien récit, l'accord est redemandé.
- Motif de signalement « J'apparais sur cette photo », avec masquage immédiat.
- Photos agrandissables au toucher dans l'historique.
- **Floutage des visages proposé, jamais imposé** :
  - après l'ajout, la photo s'affiche **nette** en aperçu ;
  - un bouton **« Flouter les visages »** lance la détection dans le navigateur et floute les visages trouvés ;
  - l'utilisateur peut ensuite déflouter un visage d'un appui, ajouter une zone de flou à la main si un visage n'a pas été détecté, ou annuler ;
  - seule la version validée par l'utilisateur est envoyée au serveur.

### 6.7 Comptes

- Connexion par **email + mot de passe**, avec réinitialisation par email.
- **Âge minimum : 15 ans, ou accord d'un parent** (âge du consentement numérique en France). Case de confirmation à la création du compte, et à chaque enregistrement fait avec un simple pseudo.
- L'utilisateur peut modifier ou supprimer ses informations et ses récits.
- **Modification sans limite de temps** :
  - une mention « modifié le … » s'affiche sur le récit ;
  - les versions précédentes sont conservées et visibles par l'admin ;
  - un contenu signalé garde son signalement même après modification.
- **Suppression de compte**, au choix de l'utilisateur :
  - tout supprimer : récits effacés, seul le passage reste (« Un détenteur anonyme ») ;
  - laisser ses récits de façon anonyme, pour ne pas appauvrir la chaîne.

### 6.8 Notifications

- Pour chaque jeton dont il a été détenteur, l'utilisateur connecté peut activer :
  - une **notification push** ;
  - et/ou un **email**.
- Déclencheur : un nouveau passage sur ce jeton (« Ton jeton vient d'arriver à Lyon ! »).
- Désactivées par défaut, activables et désactivables jeton par jeton (et en un clic depuis l'email).
- Les notifications push passent par le site installé comme application (PWA). Sur iPhone, elles ne fonctionnent que si le site est **ajouté à l'écran d'accueil**. Une vraie application sur les stores viendra plus tard.

### 6.9 Langues

- Site en **français et anglais dès la V1**.
- Langue détectée à partir du navigateur, modifiable à tout moment.
- Les récits ne sont pas traduits : ils s'affichent dans la langue où ils ont été écrits.
- Les emails et notifications sont envoyés dans la langue choisie par l'utilisateur.

---

## 7. Périmètre

### V1

- Page d'accueil et explication du principe
- Site en français et en anglais, installable comme application (PWA)
- Page jeton accessible par QR code ou saisie de l'identifiant
- Lancement d'une chaîne avec récit d'origine
- Historique avec carte du voyage
- Réclamation avec compte ou pseudo
- Récit du receveur et du donneur, avec date et lieu
- Comptes email + mot de passe
- Liste « mes jetons » et suivi de leur évolution
- Notifications push et email de nouveau passage, jeton par jeton
- Centre de notifications dans le site
- Gestion des infos perso et des contenus publiés
- Jeton du mois avec consentement opt-in
- Modération admin et signalement
- Création des lots de jetons par l'admin

### V2 (idées conservées)

- **Photos** dans les récits, avec floutage des visages proposé (voir 6.6). Le terrain est préparé dès la V1.
- **Jetons fabriqués par les utilisateurs** : génération d'un code pour fabriquer son propre jeton, ou commande d'un jeton.
- **Don simple** : transmettre un jeton sans bonne action associée.
- **Dépôt public** : laisser un jeton à un endroit précis, avec une annonce publique « un jeton est libre d'être récupéré ici ».
- **Jetons dormants** :
  - afficher « en attente depuis X jours » sur la page du jeton ;
  - rappel doux au détenteur (comptes uniquement) ;
  - encouragements envoyés par les anciens détenteurs.
- **Carte globale** de tous mes jetons dans « Mes jetons ».
- **Chiffres globaux** sur l'accueil, quand il y aura assez de passages.
- **Jeton perdu** : déclarer un jeton perdu pour que la chaîne affiche une fin propre.
- **Jetons numériques**, en plus des jetons physiques :
  - créés depuis un compte, au plus un jeton numérique jamais transmis à la fois par personne ;
  - transmis par un **lien de passage à usage unique**, qui expire (par exemple après 7 jours) et que le donneur peut annuler ; en face à face d'abord (QR code affiché sur l'écran du donneur) ;
  - l'identifiant d'un jeton numérique est public : le saisir permet de consulter, jamais de réclamer ; seul le lien de passage le permet ;
  - un visage généré à partir de l'identifiant, dans la charte, pour qu'il ressemble à un objet ;
  - à rediscuter : transmission à distance, lieu d'une bonne action faite à distance, distinction des deux types dans l'historique ;
  - écarté pour l'instant : prolonger en numérique un jeton physique perdu (s'il est retrouvé, deux jetons vivraient en parallèle avec le même identifiant).
- **Financement** : dons et vente de jetons, à rediscuter.

---

## 8. User stories

### Visiteur

| En tant que | j'aimerais | afin de |
| --- | --- | --- |
| visiteur | accéder à la page d'accueil | découvrir le projet |
| visiteur | voir le jeton du mois | découvrir une chaîne réelle |
| visiteur | me connecter | accéder à mon compte |

### Personne qui a un jeton en main

| En tant que | j'aimerais | afin de |
| --- | --- | --- |
| scanneur | scanner le QR code ou saisir l'identifiant | voir l'historique du jeton |
| premier détenteur | lancer la chaîne d'un jeton neuf avec un récit d'origine | expliquer pourquoi je la démarre |
| scanneur | cliquer sur « Je viens de recevoir ce jeton » | en devenir le détenteur |
| nouveau détenteur | utiliser un simple pseudo | enregistrer sans créer de compte |
| nouveau détenteur | décrire comment j'ai eu ce jeton | enregistrer la bonne action |
| nouveau détenteur | indiquer un lieu | faire apparaître le passage sur la carte |
| nouveau détenteur | choisir la précision du lieu | protéger ma vie privée |
| nouveau détenteur | accepter ou non la publication en jeton du mois | garder le contrôle de mes contenus |
| ancien détenteur | ajouter ma version du passage | raconter la bonne action que j'ai faite |

### Utilisateur connecté

| En tant que | j'aimerais | afin de |
| --- | --- | --- |
| utilisateur connecté | accéder à la liste de mes jetons | voir leur évolution |
| utilisateur connecté | accéder à mes infos perso | les modifier ou les supprimer |
| utilisateur connecté | voir les passages auxquels je suis lié | les modifier ou les supprimer |
| utilisateur connecté | rattacher un passage fait avec un pseudo depuis ce navigateur | retrouver ce jeton dans mon compte |
| utilisateur connecté | activer une notification push et/ou un email pour un jeton | savoir quand il fait un nouveau passage |
| utilisateur connecté | modifier un récit | corriger ou compléter mon histoire |
| utilisateur connecté | choisir le sort de mes récits en supprimant mon compte | tout effacer ou les laisser anonymes |
| utilisateur | choisir la langue du site (FR ou EN) | utiliser le site dans ma langue |
| toute personne qui voit un contenu | signaler un contenu avec une explication | protéger les personnes concernées |

### Admin

| En tant que | j'aimerais | afin de |
| --- | --- | --- |
| admin | créer un lot de jetons | les fabriquer et les distribuer |
| admin | masquer un contenu | contrôler ce qui est affiché |
| admin | traiter les signalements | faire de la modération |
| admin | supprimer un compte | faire de la modération |
| admin | voir les détails de celui qui signale (lien avec le jeton, anciens signalements) | juger de la fiabilité du signalement |
| admin | voir les détails de l'auteur du contenu signalé (signalements reçus, décisions passées) | repérer les auteurs problématiques |
| admin | marquer un passage comme contesté | signaler une réclamation abusive dans l'historique |
| admin | consulter le journal de modération | garder une trace des décisions |

---

## 9. Modèle de données (première ébauche)

```
Jeton
  id, identifiant (unique, format XXXX-XXXX-XXXX), lot_id, cree_le, statut (actif, perdu, retire)

Lot
  id, nom, cree_le, quantite

Utilisateur
  id, email (unique), mot_de_passe_hash, pseudo, role (user, admin),
  langue (fr, en), email_verifie (bool), cree_le, supprime_le

Detenteur
  id, utilisateur_id (nullable), pseudo, jeton_navigateur (pour rattachement)

Passage
  id, jeton_id, donneur_id (Detenteur, nullable pour le premier passage),
  receveur_id (Detenteur), type (origine, bonne_action, don_simple, depot),
  date, lieu_lat, lieu_lng, lieu_precision (precis, ville), lieu_libelle,
  consentement_jeton_du_mois (bool), conteste (bool)

Recit
  id, passage_id, auteur_id (Detenteur), role_auteur (origine, receveur, donneur),
  texte, langue, masque (bool), cree_le, modifie_le

VersionRecit
  id, recit_id, texte, photos (liste), cree_le

AbonnementJeton
  id, utilisateur_id, jeton_id, push (bool), email (bool)

AbonnementPush
  id, utilisateur_id, endpoint, cles, appareil, cree_le

Notification
  id, utilisateur_id, type (nouveau_passage, version_donneur, recit_masque,
  signalement_traite), cible_type, cible_id, lue (bool), cree_le

Photo  (V2, table créée dès la V1)
  id, recit_id, url, masquee (bool), cree_le

Signalement
  id, cible_type (recit, photo, passage, pseudo), cible_id,
  auteur_id (Detenteur, nullable), email, empreinte_navigateur (si sans compte),
  lien_avec_jeton (detenteur_actuel, ancien_detenteur, implique, scan),
  motif (inapproprie, pseudo_inapproprie, me_concerne, reclamation_abusive, autre), explication,
  statut (ouvert, rejete, accepte), cree_le

DecisionModeration
  id, signalement_id, admin_id, action (rejeter, masquer, supprimer,
  marquer_conteste, remplacer_pseudo, supprimer_compte), commentaire, cree_le

JetonDuMois
  id, jeton_id, mois
```

Règle d'accès : un utilisateur voit l'historique complet d'un jeton s'il existe un `Passage` de ce jeton où il est `receveur` (via un de ses `Detenteur`).

---

## 10. Architecture technique suggérée

| Brique | Choix proposé |
| --- | --- |
| Framework | Next.js (App Router), TypeScript |
| Interface | Tailwind CSS v4 et shadcn/ui (composants copiés dans le projet, accessibles grâce à Radix), thème aux couleurs de la charte. Pas de MUI : son style Material Design est trop éloigné de la charte et la bibliothèque est lourde sur mobile |
| Formulaires | React Hook Form et Zod (règles de validation partagées entre le navigateur et le serveur) |
| Base de données | PostgreSQL, avec Prisma comme ORM |
| Authentification | Auth.js (identifiants email + mot de passe), hachage Argon2 ou bcrypt |
| Stockage photos (V2) | Stockage objet compatible S3, hébergé en Europe, choisi dès la V1 |
| Traitement photos (V2) | Redimensionnement et suppression des EXIF côté serveur (sharp) |
| Floutage des visages (V2) | MediaPipe Face Detector (`@mediapipe/tasks-vision`), exécuté dans le navigateur, gratuit ; flou appliqué sur un canvas avant l'envoi |
| Carte | Leaflet + OpenStreetMap |
| Scan QR | Appareil photo natif (le QR ouvre directement l'URL), lecteur intégré au site en secours |
| Génération des QR | Bibliothèque `qrcode`, export des lots en PDF pour l'impression |
| Emails | Service transactionnel (réinitialisation de mot de passe, alertes de passage) |
| PWA et notifications | Manifest + service worker, Web Push (protocole VAPID, bibliothèque `web-push`) |
| Traduction | `next-intl`, textes FR et EN dans des fichiers séparés |
| Limite de tentatives | Compteur par appareil et adresse IP (ex. Redis ou table en base), 10 identifiants introuvables par heure |
| Hébergement | V1 : Raspberry Pi du porteur du projet, en 32 ou 64 bits (voir ci-dessous). Plus tard : hébergeur européen (Clever Cloud ou serveur loué) |
| Tâches planifiées | Planificateur dans le conteneur de l'application (tirage du jeton du mois, email quotidien aux admins) |

Le site doit être pensé **mobile d'abord** : la quasi totalité des scans se fera depuis un téléphone.

### Hébergement de la V1 sur Raspberry Pi

- **Système 64 bits recommandé, 32 bits (ARMv7) accepté** : le Raspberry Pi 4 du porteur du projet reste en 32 bits pour le moment. Node.js et Prisma ne publient plus tout pour ARMv7 : l'image utilise donc le Node.js 24 d'Alpine Linux, et un script du projet applique les migrations à la place du moteur de Prisma.
- Vérification sur le Pi : `dpkg --print-architecture` donne `arm64` (64 bits) ou `armhf` (32 bits).
- Le Raspberry Pi est **déjà installé et exposé sur Internet** par le porteur du projet ; l'application doit seulement fournir ses conteneurs.
- Versions : Node.js 24 LTS (paquet Alpine), PostgreSQL officiel.
- **Deux conteneurs Docker** :
  - `app` : l'application Next.js (mode `standalone`), avec le planificateur des tâches automatiques ;
  - `db` : PostgreSQL, avec ses données dans un volume persistant.
- Les **ports** seront fournis plus tard par le porteur du projet et configurés par variables d'environnement.
- L'image de l'application est **construite par GitHub Actions pour ARM64 et ARMv7**, démarrée avec une vraie base pour vérification, puis téléchargée par le Pi : on ne compile pas sur le Pi.
- **Sauvegarde automatique** de la base chaque nuit (`pg_dump`), copiée en dehors du Pi.
- Recommandé : données sur un SSD plutôt que sur la carte SD.
- Grâce à Docker, la migration vers un hébergeur (Clever Cloud ou serveur loué) se fera sans réécrire l'application.
- Limite acceptée pour la V1 : le site est indisponible en cas de coupure de courant ou d'Internet au domicile.
- À vérifier : en s'hébergeant soi-même, le porteur du projet est aussi hébergeur, ce qui peut avoir des conséquences sur les informations à publier dans les mentions légales.

---

## 11. Charte graphique

Inspirée du système « Warm Linen & Terracotta » : ambiance chaleureuse, humaine, papier et céramique, sans aucun code de jeu.

### Couleurs

| Rôle | Couleur | Usage |
| --- | --- | --- |
| Principale (terracotta) | `#A13923` | Boutons principaux, éléments actifs, point le plus récent sur la carte |
| Principale claire | `#C25138` | Survol, accents décoratifs (jamais sous un texte blanc de petite taille) |
| Secondaire (sauge) | `#396850` | Récit d'origine, confirmations, étiquettes « Point de départ » |
| Tertiaire (ocre) | `#845000` | Accents rares (jeton du mois) |
| Texte | `#1F1B18` | Texte principal |
| Texte secondaire | `#57423D` | Dates, mentions, aides |
| Fond | `#FFF8F5` | Fond de page (lin) |
| Cartes | `#FFFFFF` | Récits, blocs |
| Conteneurs doux | `#F6ECE7` | Bandeaux, encadrés, mot du donneur |
| Bordures | `#DEC0B9` | Séparateurs, contours de champs |
| Erreur | `#BA1A1A` | Messages d'erreur |

Choix d'accessibilité : la couleur principale retenue est `#A13923` et non `#D96248`. Le texte blanc sur `#A13923` atteint un contraste d'environ 6,7:1, alors que sur `#D96248` il n'atteint qu'environ 3,6:1, sous le minimum de 4,5:1 recommandé pour le texte courant.


### Mode sombre

- Trois choix : **Auto** (suit le système, par défaut), **Clair**, **Sombre**. Réglage dans « Mon compte › Réglages » et dans le pied de page de l'accueil ; retenu dans ce navigateur par le cookie `ricochet_theme` (lu par le serveur : pas de flash au chargement).
- Mêmes rôles de couleur, en version sombre : fond `#1A1412`, cartes `#261E1B`, texte `#F0E4DF`, texte secondaire `#D6C2BB`, principale `#FFB4A3` (texte sombre dessus), secondaire `#9FD2B4`. Toutes les couleurs sont des paires `light-dark()` dans `src/app/globals.css` : aucune couleur en dur dans les composants.
- Les fonds de carte OpenStreetMap sont assombris par un filtre.

### Typographie

- **Titres** : Newsreader (serif éditoriale), pour les titres et les pseudos des récits.
- **Texte et interface** : Plus Jakarta Sans, pour le texte, les dates, les boutons et les formulaires.
- Tailles mobile : titre principal 28 à 34 px, texte courant 16 px, petites mentions 13 à 14 px.

### Formes et profondeur

- Boutons en forme de pilule (coins entièrement arrondis).
- Cartes de récits très arrondies (24 à 32 px), fond blanc, bordure fine et chaude, ombre très diffuse.
- Champs de formulaire arrondis (16 px), bordure terracotta au focus.
- Historique en fil vertical avec des points ronds ; point de départ en sauge.
- Pas d'ombres dures, pas de noir pur.

### Espacements

- Marges mobile : 20 px.
- Grand espace entre les sections (48 px) pour laisser respirer les récits.

---

## 12. Vie privée et RGPD

- Mentions légales, politique de confidentialité et gestion des cookies.
- Droit d'accès, de modification et d'effacement depuis le compte.
- Consentement explicite pour toute publication publique (jeton du mois).
- V2 (photos) : rappel d'obtenir l'accord des personnes photographiées, floutage des visages proposé, suppression des métadonnées GPS, vigilance sur les photos d'enfants.
- Toute personne concernée peut faire masquer un contenu immédiatement via « Signaler ».
- Comptes à partir de 15 ans, ou accord d'un parent.
- Durées de conservation : notifications 365 jours ; signalements jusqu'à la décision, puis 1 an ; journal de modération 3 ans ; sauvegardes 14 jours (sur le Pi et hors du Pi) ; journaux du reverse proxy 14 jours. L'application n'enregistre jamais d'adresse IP.
- Sous-traitants : Brevo (emails, UE) et Backblaze B2 (sauvegardes chiffrées, région UE), en plus d'OpenStreetMap (cartes, Nominatim) et des services push des navigateurs.

---

## 13. Cadre du projet

- **Éditeur du site** : le porteur du projet, en nom propre, pour commencer. Les mentions légales devront indiquer son identité et l'hébergeur. Le passage en association pourra être envisagé si le projet grandit.
- **Financement V1** : pris en charge personnellement (hébergement, nom de domaine, fabrication des jetons). Aucune monétisation.
- **V2** : dons et vente de jetons à rediscuter.

---

## 14. Écrans

Maquettes de tous les écrans de la V1 : [Ricochet : maquettes](https://claude.ai/artifact/8iVWD1ZRFodRCj1uQTLH1c). Les écrans sont cliquables et reliés entre eux.

Règles communes :

- Les écrans de saisie (identification, récit, connexion) n'ont **pas de barre de navigation**, pour rester concentré ; une flèche permet de revenir en arrière.
- Un bouton d'envoi est **grisé tant que le formulaire est incomplet**, avec une phrase dessous qui dit ce qu'il manque.

Liste des écrans :

1. Page jeton
2. Identification (connexion, compte ou pseudo)
3. Formulaire du récit
4. Confirmation et proposition de compte
5. Accueil
6. Mes jetons
7. Mon compte
8. Signaler (fenêtre)
9. Jeton du mois
10. Connexion, inscription, mot de passe oublié
11. Admin : modération, fiche signalement, lots de jetons, journal
12. Notifications

### 14.0 Navigation

Barre de navigation fixée en bas de l'écran (mobile), **symétrique** : 2 entrées, le bouton central, 2 entrées.

```
[ Accueil ] [ Mes jetons ] ( SCANNER ) [ Notifications ] [ Compte ]
```

| Position | Entrée | Destination |
| --- | --- | --- |
| 1 | Accueil | Page d'accueil (14.5) |
| 2 | Mes jetons | Liste de mes jetons (14.6), ou invitation à se connecter |
| Centre | **Scanner** (bouton rond mis en avant) | Lecteur de QR code intégré au site, avec saisie manuelle de l'identifiant en secours |
| 4 | Notifications | Centre de notifications (14.12), avec une pastille s'il y a du nouveau ; invitation à se connecter sans compte |
| 5 | Compte | Mon compte (14.7), ou connexion |

Pas d'onglet de fil public de récits : seuls les détenteurs d'un jeton voient son historique (voir 6.1). La seule page publique de récits est le jeton du mois.

**Langue** : pas de sélecteur dans l'en-tête. Elle se règle dans « Mon compte › Réglages », et, pour tout le monde, dans le pied de page de l'accueil. Sans choix, elle suit le navigateur.

Ton de l'interface : **tutoiement partout**, textes simples et chaleureux, sans formules trop lyriques.

**Pas de petits textes d'explication** sous les champs ou les titres, sauf s'ils ont une vraie raison d'exister : prévenir d'une conséquence que l'utilisateur ne peut pas deviner, signaler une action possible mais invisible, ou expliquer pourquoi une action est bloquée.

### 14.1 Page jeton

Page ouverte par le scan du QR code (`/j/<identifiant>`) ou la saisie de l'identifiant.

```
[Logo]
-------------------------------------------
[ Carte du voyage : ligne entre les villes ]
 Départ : Mulhouse · Aujourd'hui : Strasbourg · 5 villes

Jeton 4F7K-2QXM-H8TB
12 bonnes actions · 5 villes · depuis mars 2026
Détenu par : Camille

[ Je viens de recevoir ce jeton ]

Son voyage
 ● 14 nov. · Strasbourg            (le dernier passage)
   Récit du receveur
   Récit du donneur (si présent)
   [Signaler]
   [ Voir les 3 autres passages ]
 ● 2 nov. · Colmar · Toi           (mes propres passages restent visibles)
   [ Voir 1 autre passage ]
 ● 3 mars · Mulhouse · Récit d'origine
 [ Réduire le voyage ]             (une fois un pli ouvert)

À ton tour : fais une bonne action…   (détenteur actuel, en bas)

SUIVRE SON VOYAGE  [Notification ◯] [Email ◯]   (petit, tout en bas, si l'on a reçu le jeton)

[ Comment ça marche ? ]

[ Je viens de recevoir ce jeton ]   (à nouveau, tout en bas)
```

Règles d'affichage :

- **Carte en haut** de la page, avant le titre.
- **Résumé** : identifiant, nombre de bonnes actions, nombre de villes, date de lancement, pseudo du détenteur actuel.
- **Historique** : mis en avant juste après le résumé, du plus récent au plus ancien, le récit d'origine en dernier. Ne sont affichés d'emblée que le dernier passage, les passages de la personne qui regarde et le point de départ ; les autres sont repliés derrière des boutons « Voir les N autres passages » placés là où ils s'insèrent. Chaque bouton n'ouvre que les passages qu'il remplace. Un bouton « Réduire le voyage » les replie tous.
- **Rappel « À ton tour »** : en bas de la page, après l'historique.
- **Alertes** (« Suivre son voyage ») : une petite ligne d'interrupteurs tout en bas de la page, pas une carte.
- **Bouton « Je viens de recevoir ce jeton »** : dans le contenu de la page, pas fixé à l'écran ; une fois sous « Détenu par … », une fois tout en bas de la page. Visible uniquement après un scan ou une saisie de l'identifiant (voir 5.4). Sur un jeton neuf, la page est courte : « Lancer la chaîne » n'apparaît qu'une fois, en haut.
- Bouton « Signaler » sur chaque récit.

#### Une seule page, des blocs selon l'état

La page jeton est **un écran unique** : la structure reste la même, seuls certains blocs apparaissent, disparaissent ou changent de texte selon l'état du jeton et la personne qui le regarde.

États :

- **Neuf** : le jeton n'a encore aucun passage.
- **Scan** : la personne vient de scanner le jeton ou de saisir son identifiant, et n'en est pas le détenteur actuel. Consultation ponctuelle si elle ne l'a jamais détenu.
- **Actuel** : la personne est le détenteur actuel (compte, ou pseudo reconnu par le navigateur).
- **Ancien** : la personne a détenu ce jeton dans le passé et consulte sa page depuis « Mes jetons » ou une notification. Si elle le scanne parce qu'elle vient de le recevoir à nouveau, la page passe en état **Scan**.

| Bloc | Neuf | Scan | Actuel | Ancien |
| --- | --- | --- | --- | --- |
| Pastille identifiant | ✓ | ✓ | ✓ | ✓ |
| Résumé (chiffres, détenteur) | « Ce jeton n'a pas encore voyagé » | ✓ | « Entre tes mains » | ✓ |
| Bouton principal (en haut, et tout en bas après un scan) | Lancer la chaîne | Je viens de recevoir ce jeton | aucun | aucun |
| Bandeau « consultation ponctuelle » | | ✓ | | |
| Rappel « À ton tour : fais une bonne action et donne-lui ce jeton » | | | ✓ | |
| Alertes push / email | | | ✓ | ✓ |
| Carte du voyage | | ✓ | ✓ | ✓ |
| Historique | | ✓ | ✓ | ✓ |
| « Modifier » sur ses propres récits | | | ✓ | ✓ |
| « Ajouter ma version » | | | | ✓ (sur le passage où il a donné le jeton) |
| « Comment ça marche ? » | ✓ | ✓ | | |

Résumé : seulement « X bonnes actions · Y villes · depuis [mois année] ». **Pas de distance en kilomètres** : elle ressemblerait à un score et serait faussée par les points déplacés pour rester discret.

#### Cas particuliers à afficher

| Cas | Affichage |
| --- | --- |
| Récit masqué par la modération | « Ce récit a été masqué par la modération » à la place du texte |
| Passage contesté | Étiquette « Passage contesté » sur le passage, contenu masqué |
| Récit modifié | Mention discrète « modifié le … » |
| Pseudo signalé | « Pseudo masqué » à la place du pseudo |
| Détenteur sans compte (pseudo) | À la place des alertes : « Crée un compte pour être prévenu des prochains passages » |
| Push indisponible sur iPhone | Aide : « Ajoute le site à ton écran d'accueil pour recevoir les notifications » |
| Récit du donneur | Encadré visuellement distinct sous le récit du receveur : « Le mot de [pseudo], qui a donné le jeton » |
| Récit d'origine | Marqué comme point de départ (étiquette « Point de départ », couleur secondaire) |

### 14.2 Identification

Affiché après « Je viens de recevoir ce jeton » ou « Lancer la chaîne », si la personne n'est pas connectée. Sauté si elle l'est déjà.

```
Jeton 4F7K-2QXM-H8TB
Super, tu as reçu ce jeton !
Comment veux-tu apparaître dans son histoire ?

[ Continuer avec un pseudo ]   (option principale)
   Pseudo : [________]
   ⓘ Sans compte, tu ne pourras pas suivre
     le voyage du jeton plus tard.

──── ou ────
[ Me connecter ]   [ Créer un compte ]
```

- Le **pseudo est l'option mise en avant** : c'est la plus rapide.
- « Créer un compte » ne fait pas quitter le parcours : la personne écrit d'abord son récit, et le compte est créé à la validation (écran 14.4). Rien n'est perdu.
- « Me connecter » ouvre la connexion puis ramène au formulaire du récit.
- « Continuer avec ce pseudo » reste grisé tant que le pseudo est vide.

### 14.3 Formulaire du récit

```
Jeton 4F7K-2QXM-H8TB · Raconte ta bonne action

Qu'est-ce qui s'est passé ?  (obligatoire)
[ zone de texte                       ]

Quand ?  [ 26/11/2026 ]

Où ?  (•) Point précis   ( ) Ville seulement
      [ mini-carte, point déplaçable ]
      ⓘ Tu peux déplacer le point pour rester discret.

☐ J'accepte que ce récit soit
  publié si ce jeton devient jeton du mois
☐ J'ai 15 ans ou plus, ou l'accord d'un parent  (obligatoire)

[ Enregistrer ]
```

- **Texte** : obligatoire, 3 caractères minimum, 1000 maximum. Le bouton « Enregistrer » reste désactivé tant que le texte est trop court. Pour un récit d'origine, la question devient « Pourquoi lances-tu cette chaîne ? ». La version du donneur, ajoutée après coup, suit la même règle.
- **Date** : préremplie avec la date du jour, modifiable. Elle ne peut être ni dans le futur, ni avant le passage précédent.
- **Lieu** : obligatoire. « Point précis » est sélectionné par défaut, placé grâce à la position du téléphone (après autorisation). Le point est toujours déplaçable. « Ville seulement » reste possible. En cas de refus d'accès à la position, la personne place le point à la main ou cherche une ville.
- **Photos** : en V2 (voir 6.6).
- **Cases** : voir 5.4 et 6.4.

### 14.4 Confirmation

```
🎉 Merci ! Le jeton 4F7K-2QXM-H8TB est à toi.

C'est le 13e passage de ce jeton.
[ Voir son voyage ]

À ton tour : fais une bonne action
et donne-lui ce jeton. En le donnant, tu peux dire :
« Ce jeton voyage de bonne action en bonne action.
  Scanne-le, raconte ce qui s'est passé,
  puis transmets-le à ton tour. »

┌───────────────────────────────────┐
│ Crée un compte pour suivre son     │
│ voyage et être prévenu de ses      │
│ prochains passages.                │
│ Email [______]  Mot de passe [___] │
│ [ Créer mon compte ]               │
│ Plus tard                          │
└───────────────────────────────────┘
```

- Si la personne a choisi « Créer un compte » à l'écran 14.2, le bloc est déjà ouvert.
- Si elle est connectée, le bloc est remplacé par les interrupteurs d'alertes push et email de ce jeton.

### 14.5 Accueil

```
[Logo]                      [FR/EN] [Connexion]
-------------------------------------------
Une bonne action, un jeton,
et une chaîne qui voyage.

[ J'ai reçu un jeton : saisir son numéro (3 × 4 cases) ]

Comment ça marche ?   (le même encadré que sur la page jeton)
 1. Fais une bonne action : Aide un voisin, un ami ou un inconnu.
 2. Donne le jeton : Offre-le à la personne que tu as aidée.
 3. Elle le scanne : Et raconte ce qui s'est passé.
 4. Elle le transmet : Par une bonne action, à son tour.

[ Jeton du mois : carte du voyage + dernier récit partagé + récit de départ ]

Rien à gagner. Juste des bonnes actions.
-------------------------------------------
Mentions légales · Confidentialité · Contact
```

- Le bloc « Jeton du mois » est **masqué tant qu'aucun tirage n'a eu lieu**.
- Le bloc montre la vraie carte (comme la page jeton), puis le dernier récit partagé et le point de départ, avec les mêmes cartes et la même frise que la page jeton. Entre les deux, la même pastille que « Voir les N autres passages » de la page jeton, sans bouton, indique « N autres passages » (tous les passages intermédiaires, partagés ou non), pour montrer que le jeton n'est pas allé directement de l'un à l'autre (sans « Signaler », présent sur la page du jeton du mois).
- Pas de chiffres globaux en V1 (ex. « 120 bonnes actions dans 35 villes ») : à envisager quand il y aura assez de passages.

### 14.6 Mes jetons

```
Mes jetons

En ce moment (1)
 ┌─────────────────────────────────┐
 │ 4F7K-2QXM-H8TB · chez toi depuis 3 j │
 │ [ mini-carte du voyage ]        │
 │ 13 passages · 6 villes          │
 │ [ Voir ]                        │
 └─────────────────────────────────┘

Passés entre mes mains (4)
 ┌─────────────────────────────────┐
 │ 9P3Q-XW7A-KD4N · maintenant à Lyon   │
 │ [ mini-carte du voyage ]        │
 │ 2 nouveaux passages ●           │
 │ 🔔 push  ✉ email                │
 └─────────────────────────────────┘
```

- Deux groupes : jetons détenus en ce moment, jetons passés entre mes mains.
- **Chaque jeton affiche sa propre mini-carte** du voyage.
- **Pastille « X nouveaux passages »** depuis ma dernière visite, qui disparaît à l'ouverture de la page du jeton.
- Boutons « Notification » et « Email » sur chaque jeton passé entre mes mains.
- Le jeton détenu en ce moment est mis en avant (bordure terracotta) et **n'a pas de boutons d'alertes** : tant qu'il est chez moi, il n'y a pas de passage à suivre. Ses alertes se règlent sur sa page.
- V2 : carte globale de tous mes jetons.

### 14.7 Mon compte

```
Mon compte

Profil
 Pseudo [Camille]   Email [c***@mail.fr]
 [ Changer le mot de passe ]

Réglages
 Langue  (•) Français  ( ) English

Notifications
 Recevoir les alertes de mes jetons  [◉]
 🔔 Push sur cet appareil  [ Activer ]   (masqué si les alertes sont coupées)

[ Me déconnecter ]

Plus d'options  ⌄   (replié par défaut)
 [ Écris-nous ]   → fenêtre : (Un bug) (Une idée) (Autre chose), Ton message, [ Envoyer ]
 [ Télécharger mes données ]
 [ Supprimer mon compte ]
   → Tout effacer
   → Garder mes récits de façon anonyme
```

- **Alertes, réglage global** : coupées, aucune notification push ni aucun email ne part, quels que soient les réglages jeton par jeton (conservés pour plus tard). Les interrupteurs par jeton (page jeton, « Mes jetons ») sont alors grisés, avec « Les alertes sont coupées dans ton compte. Les réactiver ». Le centre de notifications continue de lister les nouveautés.
- **Écris-nous** (dans « Plus d'options », ouvre une fenêtre qui monte du bas de l'écran) : signaler un bug, proposer une idée ou écrire pour autre chose. Le message part par email (Brevo) à l'adresse de contact (`CONTACT_EMAIL`), avec l'adresse du compte en « répondre à » : on répond depuis sa boîte mail. Le site ne garde pas le message. Il faut une adresse confirmée (c'est là qu'on répond) ; sinon le bouton « Envoyer » reste grisé et le dit. Au plus 5 messages par heure et par compte, et 30 par heure pour tout le site. Le bouton est masqué tant que `CONTACT_EMAIL` n'est pas renseignée.
- **Plus d'options** est replié par défaut pour éviter une mauvaise manipulation ; « Me déconnecter » reste visible en dehors.

- **Pseudo** : modifiable, le nouveau pseudo s'affiche sur tous mes passages, anciens compris.
- **Email** : modifiable, avec un lien de confirmation envoyé à la nouvelle adresse.
- **Pas de liste « Mes récits »** : on retrouve ses récits sur la page de chaque jeton, avec « Modifier mon récit ». L'écran de modification propose aussi, en bas et après confirmation, « Supprimer ce récit ».
- **Télécharger mes données** : export de mes informations et récits (droit à la portabilité, RGPD).

### 14.8 Signaler (fenêtre)

Fenêtre qui monte du bas de l'écran, par-dessus la page en cours.

```
Signaler ce contenu

Pourquoi ?
 ( ) Ce récit me concerne
 ( ) Contenu inapproprié
 ( ) Pseudo inapproprié
 ( ) Réclamation abusive (jeton enregistré sans l'avoir reçu)
 ( ) Autre

Explique pourquoi tu signales  (obligatoire)
[                                    ]

Ton email  (obligatoire sans compte)
[            ]

[ Envoyer ]
```

- **Motif et explication obligatoires** : le bouton « Envoyer » reste désactivé tant qu'aucun motif n'est choisi et que l'explication fait moins de 10 caractères.
- **Email obligatoire** pour signaler sans compte ; pour un utilisateur connecté, l'email du compte est utilisé. Il sert à prévenir de la décision et à identifier celui qui signale.
- Message après envoi : « Merci, nous allons examiner ce signalement. » Pour le motif « J'apparais », ajout de : « Ce contenu est masqué en attendant notre vérification. »

### 14.9 Jeton du mois

```
Jeton du mois · Novembre 2026
4F7K-2QXM-H8TB · 13 bonnes actions · 6 villes

[ Carte du voyage ]

 ● 14 nov. · Strasbourg
   Récit (passage avec accord)
 ● 2 nov. · Colmar
   Une bonne action à Colmar
 ...
```

- Page publique, également mise en avant sur l'accueil.
- **Voyage** : même frise que la page jeton (ligne à gauche, point de départ en dernier). Ne sont affichés d'emblée que le dernier passage et le point de départ ; les autres sont repliés derrière « Voir les N autres passages », et « Réduire le voyage » les replie.
- **Mise à jour en direct** pendant le mois : les nouveaux passages s'affichent (contenu visible seulement avec accord).
- **Pas d'archives** : seul le jeton du mois en cours est public. Le mois suivant, l'ancien jeton redevient privé.

### 14.10 Connexion, inscription, mot de passe oublié

- **Connexion** : email, mot de passe, lien « Mot de passe oublié ».
- **Inscription** : email, mot de passe, case « 15 ans ou plus, ou accord d'un parent », acceptation des CGU. Pas de champ pseudo : le compte prend le premier mot de l'email, avec une majuscule (`jean.dupont1985@…` → « Jean »), modifiable dans « Mon compte ». Le reste de l'adresse (nom, chiffres, `+…`) n'est pas repris, pour que le pseudo public ne trahisse pas l'adresse.
- **Vérification de l'email** : un lien de confirmation est envoyé. Le compte fonctionne tout de suite, mais les emails d'alerte ne partent qu'après confirmation.
- **Mot de passe oublié** : saisie de l'email, puis lien de réinitialisation valable 1 h. Message affiché, que l'adresse existe ou non : « Si un compte existe pour cette adresse, tu vas recevoir un lien valable 1 heure. » On ne révèle jamais si une adresse est inscrite.
- Les trois vues sont sur un même écran : onglets « Connexion » / « Créer un compte », et lien « Mot de passe oublié ? ».
- Après connexion ou inscription : retour à la page d'origine, et proposition de rattacher les passages faits avec un pseudo dans ce navigateur.

### 14.11 Espace admin

```
Admin   [Signalements (5)] [Jetons] [Utilisateurs] [Journal]
```

- **Signalements** : file d'attente (contenus déjà masqués en premier) et fiche détaillée (voir 6.5). Actions : Rejeter, Masquer, Supprimer, Marquer contesté, Remplacer le pseudo, Supprimer le compte.
- **Jetons** : créer un lot (nom, quantité) ; voir la liste des jetons d'un lot (identifiant, nombre de passages, ville actuelle) ; télécharger le PDF des QR codes à imprimer ; rechercher un jeton et voir tout son historique, contenus masqués compris, ainsi que sa page publique (carte et récits).
- **Accès** : lien « Espace admin » dans la page Compte des admins, et bouton « Retour à l'app » dans l'en-tête de l'espace admin.
- **Utilisateurs** : rechercher un compte ; voir ses jetons, récits et signalements ; le supprimer.
- **Journal** : toutes les décisions de modération (admin, action, date).
- **Rôle admin** : attribué uniquement en base de données par le développeur, pas d'interface pour le donner ou le retirer.

Deux versions :

- **Ordinateur** : menu latéral, file des signalements à gauche, fiche détaillée à droite, les 6 actions sous la fiche.
- **Mobile** : onglets horizontaux (Signalements, Jetons, Utilisateurs, Journal), file en cartes, fiche plein écran avec retour à la file et position (« 1 sur 5 »). **Rejeter** et **Masquer**, les décisions les plus fréquentes, sont fixées en bas de l'écran ; les autres actions sont dans la fiche.

### 14.12 Notifications

```
Notifications

 ● Ton jeton 9P3Q-XW7A-KD4N vient d'arriver à Lyon    il y a 2 h
 ● Thomas a ajouté sa version sur ton passage          hier
   Ton signalement a été traité                        3 nov.
   ...
```

- Réservé aux utilisateurs connectés ; sans compte, l'onglet invite à se connecter ou à créer un compte.
- Types de notifications :
  - nouveau passage sur un jeton suivi ;
  - le donneur a ajouté sa version sur mon passage ;
  - mon récit a été masqué par la modération ;
  - décision prise sur un de mes signalements.
- Les notifications non lues sont marquées d'un point ; une pastille apparaît sur l'onglet de la barre de navigation.
- Toucher une notification ouvre la page concernée et la marque comme lue. Un bouton « Tout marquer lu » est proposé quand il reste des notifications non lues.
- Le centre de notifications affiche **toujours** les nouveaux passages des jetons suivis ; les interrupteurs push et email (14.6) décident seulement si on est prévenu en plus hors du site.

## 15. Plan de développement V1

La V1 est découpée en 7 lots. Chaque lot se termine par quelque chose qu'on peut tester de bout en bout. Taille indicative : S (petit), M (moyen), L (gros).

### Lot 1 : Socle (M)

- Projet Next.js (App Router, TypeScript), PostgreSQL et Prisma.
- Modèle de données complet de la section 9 (tables V2 comprises : `Photo`, types de passage `don_simple` et `depot`), pour ne pas avoir à le refaire.
- Charte graphique (section 11) : couleurs, polices, composants de base (boutons, champs, cartes, pastilles, interrupteurs), barre de navigation.
- Traduction FR / EN avec `next-intl`.
- Conteneurs Docker `app` et `db`, image ARM64 et ARMv7 construite par GitHub Actions, déploiement sur le Raspberry Pi, sauvegarde nocturne de la base.

**Terminé quand** : le site vide est en ligne, en français et en anglais, avec la barre de navigation.

### Lot 2 : Jetons (M)

- Génération des identifiants (12 caractères, 3 blocs de 4, sans caractères ambigus).
- Admin minimal : créer un lot, télécharger le PDF des QR codes à imprimer.
- QR code pointant vers `/j/<identifiant>?scan=1`.
- Page jeton en lecture : état « Jeton neuf » et état « Scan », carte (Leaflet + OpenStreetMap), historique.
- Saisie de l'identifiant (accueil et scanner) avec la limite de 10 tentatives par heure.

**Terminé quand** : on imprime un lot de jetons, on scanne un QR code et on tombe sur la bonne page.

### Lot 3 : Réclamation (L)

- Bouton « Je viens de recevoir ce jeton » et « Lancer la chaîne », uniquement après un scan ou une saisie.
- Identification par pseudo (mémorisé dans le navigateur).
- Formulaire du récit : texte, date, lieu (point précis déplaçable ou ville), cases jeton du mois et âge.
- Confirmation avec le rappel « À ton tour ».
- Règles : pas de réclamation de son propre jeton, retour possible à un ancien détenteur.
- Récit du donneur (« Ajouter ma version ») depuis le même navigateur.

**Terminé quand** : une chaîne complète fonctionne sans compte, du premier détenteur au cinquième passage.

### Lot 4 : Comptes (L)

- Inscription, connexion, vérification de l'email (non bloquante), mot de passe oublié.
- Création de compte depuis la confirmation, rattachement des passages faits avec un pseudo dans ce navigateur.
- États « Détenteur actuel » et « Ancien détenteur » de la page jeton.
- « Mes jetons » et « Mon compte » : modification du pseudo, de l'email et des récits (avec historique des versions), export des données, suppression du compte avec choix du sort des récits.

**Terminé quand** : un utilisateur crée son compte, retrouve tous ses jetons et suit leur voyage.

### Lot 5 : Modération (M)

- Fenêtre « Signaler » : motifs, explication obligatoire, email sans compte, limite de 5 par jour.
- Masquage automatique (« Ce récit me concerne » immédiat, 3 signalements pour « Contenu inapproprié »).
- Espace admin ordinateur et mobile : file, fiche, 6 actions, journal de modération.
- Affichage des cas particuliers : récit masqué, passage contesté, pseudo masqué.
- Email récapitulatif quotidien aux admins.

**Terminé quand** : un contenu signalé peut être traité de bout en bout par un admin, sur ordinateur et sur téléphone.

### Lot 6 : Notifications (M)

- Centre de notifications et pastille dans la barre de navigation.
- Réglages push et email jeton par jeton.
- Emails : nouveau passage, version du donneur, récit masqué, signalement traité.
- Application installable (PWA) et notifications push (Web Push), avec l'aide iPhone.

**Terminé quand** : un ancien détenteur reçoit une notification sur son téléphone quand son jeton fait un nouveau passage.

### Lot 7 : Finitions et lancement (M)

- Jeton du mois : tirage automatique chaque mois (tâche quotidienne, dès que le mois n'en a pas), page publique en direct, bloc sur l'accueil.
- Pages légales : mentions légales, confidentialité, CGU.
- Accessibilité (contrastes, navigation au clavier, lecteurs d'écran) et performances sur mobile.
- Tests avec quelques vrais jetons dans l'entourage avant l'ouverture.

**Terminé quand** : le site est ouvert au public avec un premier lot de jetons en circulation.

### Ordre et dépendances

Les lots 1 à 3 s'enchaînent dans l'ordre : à la fin du lot 3, l'idée est déjà testable dans la vraie vie. Les lots 4, 5 et 6 dépendent du lot 3 et peuvent se faire dans l'ordre de son choix, le lot 6 ayant besoin des comptes du lot 4. Le lot 7 vient en dernier.

---

## 16. Conventions de développement

- **Nom du projet** : Ricochet. Dépôt GitHub : `frapuks/Iron-Ricochet` (« Iron- » est la nomenclature des dépôts du porteur du projet, pas une partie du nom).
- **Open source** : le code est public. Aucun secret dans le dépôt (mots de passe, clés, ports et adresses du Raspberry Pi restent dans des fichiers `.env` non versionnés). Licence à choisir avant de rendre le dépôt public.
- **Développeur unique** : pas de règles de relecture obligatoire ; vérifications automatiques (lint, types, tests) sur chaque pull request.
- **Langue** : code, noms de tables, commentaires et messages de commit en anglais ; interface en français et en anglais.
- **Outils** : npm (paquets), Vitest (tests unitaires), Playwright (parcours clés : scan, réclamation, signalement).

Correspondance des noms du modèle de données :

| Document | Code |
| --- | --- |
| Jeton | `Token` |
| Lot | `Batch` |
| Utilisateur | `User` |
| Detenteur | `Holder` |
| Passage | `Passage` |
| Recit | `Story` |
| VersionRecit | `StoryVersion` |
| Photo | `Photo` |
| Signalement | `Report` |
| DecisionModeration | `ModerationDecision` |
| AbonnementJeton | `TokenSubscription` |
| AbonnementPush | `PushSubscription` |
| Notification | `Notification` |
| JetonDuMois | `TokenOfTheMonth` |

---

## 17. Nom retenu

**Ricochet** : une bonne action qui rebondit de personne en personne.

Autres propositions écartées : De main en main, Le Relais, Passe-le, Fil rouge, Petit caillou.
