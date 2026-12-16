import { FIGURES as F, LEGAL_UPDATED, REPO_URL, TO_FILL } from "./constants";
import type { LegalDoc, LegalFacts, LegalKind } from "./types";

const fill = (value: string | null) => value ?? TO_FILL.fr;
const c = F.cookies;
const heures = (n: number) => (n === 1 ? "1 heure" : `${n} heures`);
const ans = (n: number) => (n === 1 ? "1 an" : `${n} ans`);

export const fr: Record<LegalKind, (f: LegalFacts) => LegalDoc> = {
  legal: (f) => ({
    title: "Mentions légales",
    updated: LEGAL_UPDATED,
    sections: [
      {
        id: "publisher",
        heading: "Éditeur du site",
        blocks: [
          { p: `Ricochet est un projet personnel, édité par une personne privée, à titre non professionnel et sans aucune rémunération\u00a0: ${fill(f.publisher)}, ${fill(f.address)}.` },
          { p: `Directeur de la publication\u00a0: ${fill(f.publisher)}.` },
        ],
      },
      {
        id: "host",
        heading: "Hébergement",
        blocks: [{ p: `Le site est hébergé par\u00a0: ${fill(f.host)}.` }],
      },
      {
        id: "contact",
        heading: "Contact",
        blocks: [{ p: `Pour toute question, écris à\u00a0: ${fill(f.contactEmail)}.` }],
      },
      {
        id: "moderation",
        heading: "Modération",
        blocks: [
          { p: "Chaque récit a un bouton «\u00a0Signaler\u00a0», utilisable avec ou sans compte. Un récit signalé avec le motif «\u00a0Ce récit me concerne\u00a0» est masqué tout de suite, avant même d’être examiné." },
          { p: `Les admins examinent chaque signalement. Le délai de traitement visé est de ${heures(F.moderationHours)}.` },
        ],
      },
      {
        id: "source",
        heading: "Code source",
        blocks: [{ p: `Ricochet est un logiciel libre, publié sous licence AGPL-3.0. Son code source est consultable ici\u00a0: ${REPO_URL}.` }],
      },
      {
        id: "maps",
        heading: "Cartes",
        blocks: [
          { p: "Les cartes utilisent les données © les contributeurs d’OpenStreetMap, disponibles sous licence ODbL (Open Database License)." },
          { p: "La recherche de lieux utilise Nominatim, le service de recherche d’OpenStreetMap." },
        ],
      },
    ],
  }),

  privacy: (f) => ({
    title: "Politique de confidentialité",
    updated: LEGAL_UPDATED,
    sections: [
      {
        id: "controller",
        heading: "Qui est responsable de tes données",
        blocks: [
          { p: `Le responsable du traitement est l’éditeur du site\u00a0: ${fill(f.publisher)}, ${fill(f.address)}.` },
          { p: `Pour toute question sur tes données, écris à\u00a0: ${fill(f.contactEmail)}.` },
        ],
      },
      {
        id: "data",
        heading: "Les données que Ricochet garde",
        blocks: [
          { p: "Ricochet garde seulement ce qu’il faut pour retracer le voyage des jetons\u00a0:" },
          {
            list: [
              "si tu crées un compte\u00a0: ton email, ton mot de passe (enregistré seulement sous forme hachée, personne ne peut le relire), ton pseudo, ta langue, le fait que ton email soit confirmé ou non, la date de ta dernière visite de chacun de tes jetons, tes sessions de connexion (une empreinte de leur clé et la date de ta dernière visite) et, pendant un changement d’email, la nouvelle adresse en attente de confirmation\u00a0;",
              "sans compte\u00a0: le pseudo que tu choisis, et une clé enregistrée dans ton navigateur (un cookie) qui permet de te reconnaître comme détenteur\u00a0;",
              "pour chaque passage\u00a0: la date, le lieu (un point précis ou seulement la ville\u00a0; tu peux déplacer le point pour rester discret) et ton accord, ou non, pour le jeton du mois\u00a0;",
              "tes récits, et leurs versions précédentes quand tu les modifies\u00a0;",
              "quand tu signales un contenu\u00a0: ton email, ton explication, ton lien avec le jeton et l’identifiant anonyme de ton appareil\u00a0;",
              "quand tu nous écris depuis Mon compte («\u00a0Plus d’options › Écris-nous\u00a0»)\u00a0: ton message, son sujet, ton pseudo et ton email nous sont envoyés par email, pour pouvoir te répondre. Le site lui-même ne les garde pas\u00a0;",
              "si tu as un compte\u00a0: tes notifications, tes réglages d’alertes jeton par jeton, et les abonnements aux notifications push des appareils où tu les as activées\u00a0;",
              "des compteurs anti-abus, liés à l’identifiant anonyme de ton appareil ou à l’adresse email saisie\u00a0: les recherches de jeton qui n’ont rien trouvé, les tentatives de connexion, les envois d’emails et les messages «\u00a0Écris-nous\u00a0»\u00a0;",
              "le journal de modération\u00a0: chaque décision des admins (action, date, contenu concerné). Il garde le nom affiché au moment de la décision, même si le compte est supprimé ensuite.",
            ],
          },
          { p: `L’application n’enregistre jamais ton adresse IP. Le serveur placé devant elle (le reverse proxy) tient des journaux techniques (adresse IP, page demandée, date et navigateur), gardés ${F.proxyLogDays} jours, pour diagnostiquer les pannes et les attaques.` },
        ],
      },
      {
        id: "purposes",
        heading: "Pourquoi, et sur quelle base",
        blocks: [
          {
            list: [
              "faire fonctionner Ricochet (retracer le voyage des jetons, gérer ton compte, t’envoyer les emails qui le concernent)\u00a0: c’est l’exécution des conditions d’utilisation que tu acceptes\u00a0;",
              "publier ton pseudo et ton récit sur la page du jeton du mois, et t’envoyer des notifications push\u00a0: seulement avec ton accord\u00a0;",
              "limiter les abus, modérer les contenus et protéger le site\u00a0: c’est l’intérêt légitime de Ricochet et de ses utilisateurs.",
            ],
          },
        ],
      },
      {
        id: "visibility",
        heading: "Qui voit quoi",
        blocks: [
          {
            list: [
              "les détenteurs actuels et anciens d’un jeton voient tout son historique\u00a0: pseudos, dates, lieux et récits\u00a0;",
              "une personne qui scanne le jeton, ou saisit son identifiant, le voit aussi, au moment du scan\u00a0;",
              "les admins du site, pour la modération\u00a0: ils peuvent consulter l’historique d’un jeton, les contenus signalés, les versions précédentes des récits et les comptes (email compris)\u00a0;",
              "à part eux, personne d’autre n’y a accès, sauf pour le jeton du mois.",
            ],
          },
          { p: "Chaque mois, un jeton est tiré au hasard et sa page devient publique\u00a0: c’est le jeton du mois. Elle montre seulement les passages dont l’auteur a donné son accord. Les autres n’y apparaissent que sous la forme «\u00a0une bonne action à <ville>\u00a0», avec la date. Le mot du donneur n’y est jamais publié, et les lieux de la carte sont arrondis à environ 1 km." },
        ],
      },
      {
        id: "cookies",
        heading: "Cookies",
        blocks: [
          { p: "Ricochet n’utilise que cinq cookies, tous nécessaires au fonctionnement du site. C’est pour ça qu’il n’y a pas de bandeau à accepter. Aucun cookie de mesure d’audience, de publicité ou de pistage." },
          {
            list: [
              `${c.device.name}\u00a0: un identifiant anonyme de ton appareil, pour limiter les abus. ${c.device.days} jours.`,
              `${c.holder.name}\u00a0: une clé qui retient les passages enregistrés depuis ce navigateur, pour te reconnaître comme détenteur et te proposer de les rattacher à un compte. ${c.holder.days} jours, renouvelés à chaque enregistrement. Effacée quand tu te déconnectes, sauf si elle garde des passages pas encore rattachés à un compte.`,
              `${c.session.name}\u00a0: te garde connecté à ton compte. ${c.session.days} jours, renouvelés à chaque visite.`,
              `${c.locale.name}\u00a0: la langue que tu as choisie. ${c.locale.days} jours.`,
              `${c.theme.name}\u00a0: le thème que tu as choisi (clair, sombre ou automatique). ${c.theme.days} jours.`,
            ],
          },
          { p: "Les polices du site sont servies par Ricochet lui-même." },
        ],
      },
      {
        id: "recipients",
        heading: "Qui reçoit des données",
        blocks: [
          { p: "Tes données ne sont ni vendues ni utilisées pour de la publicité. Quelques services techniques en reçoivent une partie\u00a0:" },
          {
            list: [
              "les serveurs de cartes d’OpenStreetMap (fondation OpenStreetMap, OSMF)\u00a0: ton navigateur leur demande directement les images des cartes, ils reçoivent donc ton adresse IP\u00a0;",
              `Nominatim (fondation OpenStreetMap)\u00a0: quand tu cherches une ville, il reçoit seulement le texte saisi. Quand tu places ou déplaces le point (ta position y compris), il reçoit ce point arrondi à ${F.nominatimDecimals} décimales (environ 100 m), pour trouver la ville. Tout passe par le serveur de Ricochet\u00a0: Nominatim ne reçoit jamais ton adresse IP\u00a0;`,
              "le service d’envoi des emails\u00a0: Brevo, une société française dont les serveurs sont dans l’Union européenne. Il reçoit ton adresse email et le contenu des emails\u00a0;",
              "le stockage des sauvegardes\u00a0: Backblaze, dans sa région Union européenne. Il garde une copie chiffrée de la base de données\u00a0;",
              "si tu actives les notifications push, le service de ton navigateur\u00a0: Google (Chrome, Android), Mozilla (Firefox), Microsoft (Edge, Windows) ou Apple (Safari, iPhone). Il reçoit une notification chiffrée et l’adresse d’abonnement de ton appareil. Certains de ces services sont situés hors de l’Union européenne\u00a0;",
              `l’hébergeur du site\u00a0: ${fill(f.host)}.`,
            ],
          },
        ],
      },
      {
        id: "retention",
        heading: "Combien de temps",
        blocks: [
          {
            list: [
              "ton compte\u00a0: jusqu’à ce que tu le supprimes\u00a0;",
              `tes sessions de connexion\u00a0: ${F.sessionDays} jours après ta dernière visite\u00a0;`,
              `les liens envoyés par email\u00a0: ${heures(F.resetLinkHours)} pour changer de mot de passe, ${F.verifyLinkDays} jours pour confirmer ton adresse, ${heures(F.changeEmailLinkHours)} pour changer d’email. Ils sont effacés quand ils expirent, ou ${heures(F.usedLinkHours)} après avoir servi\u00a0;`,
              `les notifications\u00a0: ${F.notificationDays} jours\u00a0;`,
              "les abonnements aux notifications push\u00a0: jusqu’à ce que tu les coupes sur l’appareil, que le service push les déclare périmés, ou que tu supprimes ton compte\u00a0;",
              `les compteurs anti-abus\u00a0: ils ne comptent que sur ${heures(F.antiAbuseHours)}, et sont effacés au plus tard le lendemain\u00a0;`,
              "les cookies\u00a0: voir la liste plus haut\u00a0;",
              `les signalements\u00a0: jusqu’à la décision des admins, puis ${ans(F.reportYears)}\u00a0;`,
              `le journal de modération, avec le nom affiché au moment de chaque décision\u00a0: ${ans(F.moderationLogYears)}\u00a0;`,
              `les sauvegardes de la base\u00a0: ${F.backupDays} jours. Une donnée effacée disparaît donc aussi des sauvegardes au bout de ${F.backupDays} jours\u00a0;`,
              "les passages restent dans la chaîne, pour ne pas la casser. Si tu supprimes ton compte, ils apparaissent au nom d’«\u00a0Un détenteur anonyme\u00a0».",
            ],
          },
        ],
      },
      {
        id: "rights",
        heading: "Tes droits",
        blocks: [
          { p: "Tu peux accéder à tes données, les corriger, les effacer, t’opposer à leur utilisation, en limiter l’usage et les récupérer (portabilité)\u00a0:" },
          {
            list: [
              "depuis Mon compte\u00a0: «\u00a0Plus d’options › Télécharger mes données\u00a0» te donne une copie de tes données, et tu peux modifier ton pseudo et ton email\u00a0; tes récits se modifient depuis la page de chaque jeton\u00a0;",
              "«\u00a0Supprimer mon compte\u00a0» te laisse deux choix\u00a0: tout effacer (tes récits disparaissent, seuls tes passages restent, au nom d’«\u00a0Un détenteur anonyme\u00a0»), ou laisser tes récits de façon anonyme. Dans les deux cas, les signalements que tu as faits gardent l’email que tu avais donné, et le journal de modération garde le nom affiché au moment de chaque décision\u00a0;",
              "sur un récit qui parle de toi, «\u00a0Signaler\u00a0», puis «\u00a0Ce récit me concerne\u00a0», le masque tout de suite\u00a0;",
              `sans compte, écris à\u00a0: ${fill(f.contactEmail)}.`,
            ],
          },
          { p: "Pour retirer ton accord au jeton du mois sur un passage, supprime son récit depuis Mon compte, ou écris au contact." },
          { p: "Si tu estimes que tes droits ne sont pas respectés, tu peux adresser une réclamation à la CNIL (cnil.fr)." },
        ],
      },
      {
        id: "minors",
        heading: "Âge minimum",
        blocks: [
          { p: `Ricochet est ouvert à partir de ${F.minAge} ans, ou avant avec l’accord d’un parent. On te le demande à la création d’un compte, et à chaque enregistrement fait avec un simple pseudo.` },
        ],
      },
      {
        id: "security",
        heading: "Sécurité",
        blocks: [
          { p: `Le site est servi en HTTPS. Les mots de passe sont enregistrés seulement sous forme hachée. Les cookies ${c.device.name}, ${c.holder.name} et ${c.session.name} sont «\u00a0httpOnly\u00a0»\u00a0: les scripts de la page ne peuvent pas les lire.` },
        ],
      },
    ],
  }),

  terms: (f) => ({
    title: "Conditions générales d’utilisation",
    updated: LEGAL_UPDATED,
    sections: [
      {
        id: "purpose",
        heading: "Ce qu’est Ricochet",
        blocks: [
          { p: "Ricochet retrace le voyage de jetons de bonnes actions. Quand tu fais une bonne action, tu donnes un jeton. La personne aidée le scanne, raconte la bonne action reçue, puis le transmet à son tour." },
          { p: "Le service est gratuit, et il n’y a rien à gagner\u00a0: pas de points, pas de classement, pas de badge. En utilisant le site, tu acceptes ces conditions." },
        ],
      },
      {
        id: "access",
        heading: "Qui peut l’utiliser",
        blocks: [
          { p: `Ricochet est ouvert à partir de ${F.minAge} ans, ou avant avec l’accord d’un parent. Tu peux enregistrer un passage sans compte, avec un simple pseudo.` },
        ],
      },
      {
        id: "accounts",
        heading: "Ton compte",
        blocks: [
          { p: "Un seul compte par personne. Garde ton mot de passe pour toi. Ton pseudo est un simple nom affiché\u00a0: il n’est pas réservé, deux personnes peuvent avoir le même." },
        ],
      },
      {
        id: "content",
        heading: "Ce que tu écris",
        blocks: [
          {
            list: [
              "tu es responsable de ce que tu écris\u00a0;",
              "n’écris pas d’informations personnelles sur d’autres personnes (nom complet, adresse, téléphone…) sans leur accord, et rien d’illégal\u00a0;",
              "ton récit est visible par les détenteurs du jeton et par les personnes qui le scannent. Il n’apparaît sur la page du jeton du mois que si tu l’as accepté\u00a0;",
              "les récits ne sont pas traduits\u00a0: ils s’affichent dans la langue où ils ont été écrits\u00a0;",
              "tu peux modifier tes récits à tout moment. La mention «\u00a0modifié\u00a0» s’affiche alors, et les versions précédentes restent visibles par les admins.",
            ],
          },
        ],
      },
      {
        id: "token-of-the-month",
        heading: "Jeton du mois",
        blocks: [
          { p: "Chaque mois, un jeton est tiré au hasard et sa page devient publique jusqu’à la fin du mois. Seuls les passages dont l’auteur a donné son accord y montrent leur pseudo et leur récit. Les autres n’y apparaissent que sous la forme «\u00a0une bonne action à <ville>\u00a0», avec la date. Les contenus masqués par la modération y restent masqués." },
        ],
      },
      {
        id: "moderation",
        heading: "Modération",
        blocks: [
          {
            list: [
              "chaque récit a un bouton «\u00a0Signaler\u00a0», avec ou sans compte. Les motifs\u00a0: contenu inapproprié, pseudo inapproprié, «\u00a0Ce récit me concerne\u00a0», réclamation abusive ou autre. Une explication est toujours demandée\u00a0;",
              `${F.reportsPerDay} signalements maximum par personne et par jour\u00a0;`,
              "«\u00a0Ce récit me concerne\u00a0» masque le récit tout de suite, avant même la vérification\u00a0;",
              `un contenu signalé comme inapproprié par ${F.autoHideReports} personnes différentes est masqué automatiquement\u00a0;`,
              `les admins examinent chaque signalement, en visant ${heures(F.moderationHours)}. Ils peuvent rejeter le signalement, masquer ou supprimer le contenu, marquer un passage comme contesté, remplacer un pseudo par «\u00a0Pseudo masqué\u00a0», ou supprimer un compte en cas d’abus répétés.`,
            ],
          },
        ],
      },
      {
        id: "tokens",
        heading: "Le jeton physique",
        blocks: [
          { p: "Le jeton n’appartient à personne\u00a0: il voyage. Celui ou celle qui l’a en main peut l’enregistrer en le scannant." },
          { p: "Un enregistrement abusif (fait sans avoir reçu le jeton) peut être signalé. La modération marque alors le passage comme «\u00a0contesté\u00a0» et masque son contenu. Le passage reste dans la chaîne, et la personne qui a vraiment le jeton peut l’enregistrer à nouveau." },
        ],
      },
      {
        id: "notifications",
        heading: "Notifications",
        blocks: [
          { p: "Les notifications sont désactivées par défaut. Pour chaque jeton que tu as eu, tu peux activer une notification sur ton appareil et/ou un email à chaque nouveau passage, puis les couper quand tu veux." },
        ],
      },
      {
        id: "liability",
        heading: "Responsabilité",
        blocks: [
          { p: "Ricochet est fourni tel quel, sans garantie. Le site est hébergé par un particulier\u00a0: il peut être indisponible, ralentir ou s’arrêter, sans préavis." },
        ],
      },
      {
        id: "deletion",
        heading: "Supprimer ton compte",
        blocks: [
          { p: "Tu peux supprimer ton compte à tout moment depuis Mon compte, au choix\u00a0: tout effacer (tes récits disparaissent, tes passages restent au nom d’«\u00a0Un détenteur anonyme\u00a0»), ou laisser tes récits de façon anonyme, pour ne pas appauvrir la chaîne. Dans les deux cas, les signalements que tu as faits gardent l’email que tu avais donné, et le journal de modération garde le nom affiché au moment de chaque décision." },
        ],
      },
      {
        id: "changes",
        heading: "Changements",
        blocks: [
          { p: "Ces conditions peuvent évoluer. La date de dernière mise à jour est indiquée en haut de cette page." },
        ],
      },
      {
        id: "law",
        heading: "Droit applicable",
        blocks: [
          { p: `Ces conditions sont soumises au droit français. En cas de désaccord, cherchons d’abord une solution ensemble\u00a0: écris à ${fill(f.contactEmail)}.` },
        ],
      },
    ],
  }),
};
