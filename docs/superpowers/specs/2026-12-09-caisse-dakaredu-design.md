# DakarEDU — Caisse : conception

Date : 9 décembre 2026. Validé en conversation avec le demandeur (carte blanche sur le « comment »).

## Pourquoi

L'école n'a plus accès à son application de gestion. En attendant la nouvelle, le comptable (M. Lom)
fait tout à la main :

1. il saisit chaque paiement dans la fiche « Tableau Frais d'écolage 2026-2027 » (Excel) ;
2. il refait un reçu en modifiant un fichier Word (reçu Scolarité, reçu Transport) ;
3. chaque soir il recopie les opérations du jour dans « BILAN DU jj » (Excel : paiements + dépenses)
   puis dans le bilan Word (entrées, sorties, chèques, espèces du jour).

But : **remplacer le remplissage manuel par un remplissage automatique, sans rien changer aux
documents** (reçus, fiche Excel, bilans). Usage temporaire, hébergement gratuit.

## Objectifs

- Encaisser un paiement en quelques clics ; le reçu sort tout seul, au format du modèle Word.
- La fiche Excel de l'année se télécharge à jour, à l'identique (Feuille1, 37 colonnes, ligne FIN).
- Le bilan du jour (Excel et page imprimable du bilan Word) se remplit tout seul à partir des
  paiements, des dépenses et des chèques saisis.
- Historique des reçus, réimpression à tout moment, annulation avec motif.
- Tableau de bord clair : aperçu de la journée, du mois, de l'année.
- Saisie des dépenses du jour et des chèques.
- Transport : on cherche un élève de la base, on le coche « inscrit au transport » avec son tarif
  et ses mois ; il apparaît ensuite à la caisse.

## Non-objectifs

- Pas d'inscription d'élèves (la liste vient de la fiche Excel). Exception : un bouton minimal
  « ajouter un élève » (prénom, nom, classe) pour un élève absent de la fiche.
- Pas de rôles multiples, pas de portail parents, pas de paiement en ligne.
- Pas de gestion de plusieurs années scolaires (usage temporaire : 2026-2027 seulement).

## Anti-objectifs (échec même si « ça marche »)

- Un document imprimé qui diffère du modèle de l'école.
- Une interface qui « fait IA » : dégradés, couleurs vives multiples, icônes décoratives, emojis,
  cartes arrondies partout, textes marketing.
- Une erreur d'argent : montant perdu, reçu en double, numéro réutilisé, suppression silencieuse.

## Contraintes

- Gratuit : Netlify (offre gratuite) + base PostgreSQL Neon (offre gratuite, Francfort).
- Un seul profil d'utilisateur : « comptable », accès complet. Premier compte : M. Lom.
  Chaque comptable change son mot de passe et peut créer d'autres comptes identiques.
- Données d'élèves mineurs : minimum exposé publiquement.

## Approches envisagées

1. **Reprendre l'application existante du dépôt** (Next.js + Prisma + PostgreSQL) — **retenue.**
   La comptabilité (échéances, paiements partiels, numéros de reçu sans doublon, annulation,
   import/export de la fiche à l'identique) existe et est testée. On retire les rôles et
   l'inscription, on ajoute dépenses, chèques, rubriques annexes, bilan, transport, comptes,
   et on refait l'interface.
2. Repartir de zéro avec une application neuve : plus long, et on réécrirait la partie la plus
   risquée (l'argent) sans gain pour l'utilisateur.
3. Garder Excel/Word et automatiser par macros : fragile, pas d'historique fiable, pas d'accès
   à plusieurs postes.

## Décisions prises avec le demandeur

- **Numéro de reçu** : format `AAAAMMNNNN` (ex. 2026120001), unique, jamais réutilisé.
  Le numéro de départ est réglable dans Paramètres.
- **Reçu Scolarité** : même mise en page que le modèle Word (logo, cadre « Année scolaire »,
  bandeau « Objet : Reçu de paiement », identité de l'élève, tableau des prestations,
  références bancaires BOA, cadre « La comptabilité »). Le tableau montre **tous** les mois avec
  deux colonnes de montant : « Déjà payé » et « Payé ce jour » (en gras, encadré), puis la date.
  Total versé à ce jour en bas.
- **Reçu Transport** : séparé, même mise en page que le modèle « Reçu de paiement TRANSPORT ».
- **Rubriques annexes** (cantine, cours de vacances, camp, uniforme, fascicules, arriérés
  uniformes, BEFEM, scolarité 2025/2026) : montant libre, paiement en plusieurs fois possible.
  Reçu de même gabarit (Désignation / Montant).
- **Orange Money / Wave** : paiements reçus par ces moyens ; retirés du total pour obtenir les
  espèces. **Chèques** : n°, banque, montant, émetteur, « profit » (= élève concerné).
- **Bilan du jour** : reprend les rubriques et les lettres du bilan Word (A inscriptions,
  B mensualités, C prestations annexes, D arriérés, E = A+B+C+D, F dépenses diverses, G chèques)
  et la ligne « RECETTES DU JOUR EN ESPECES : E-F-G », où le dernier terme regroupe tout ce qui
  n'est pas en espèces (chèques, Orange, Wave), comme dans le bilan du 4 décembre.
  Signatures : « LE RESPONSABLE — M. ABDOU DIAKHATE » et « LA CAISSIERE — MME DIALLO » sur le
  bilan Word ; « RESPONSABLE MR. DIAKHATE / CAISSIER Mr.LOM » sur le bilan Excel, tels qu'écrits
  dans les modèles (modifiables dans Paramètres).
- **Données de départ** : import de la fiche « situation au 01 déc. 2026 », qui contient toute
  l'année (juillet à décembre). Les paiements faits après la date de la fiche sont saisis
  normalement dans l'application.
- **Fiche Excel exportée** : Feuille1 seule, identique au modèle ; le suivi transport est un
  fichier séparé.
- **Sécurité** : mots de passe hachés, blocage après 5 essais ratés, compte désactivé déconnecté
  immédiatement, session de 8 h, changement de mot de passe obligatoire à la première connexion,
  journal de toutes les actions, aucune suppression d'argent (annulation avec motif), page de
  vérification du reçu limitée au numéro, montant, date et statut.

## Interface

- Thème clair et thème sombre (choix mémorisé), police de base 17-18 px, titres nets, chiffres
  alignés (chiffres tabulaires), une seule couleur d'accent : le bleu du logo.
- Navigation latérale sobre : Tableau de bord, Caisse, Élèves, Transport, Dépenses, Reçus,
  Bilan du jour, Fiche Excel, Comptes (et profil).
- Tableau de bord : encaissé aujourd'hui (espèces, Orange/Wave, chèques), dépenses du jour,
  espèces en caisse, encaissé ce mois, taux de recouvrement par mois, impayés par classe,
  derniers reçus.

## Laissé au constructeur

- Détail du découpage des écrans, composants, et des requêtes.
- Tarif transport par défaut (30 000 F, modifiable par élève), mois par défaut (octobre à juin).
