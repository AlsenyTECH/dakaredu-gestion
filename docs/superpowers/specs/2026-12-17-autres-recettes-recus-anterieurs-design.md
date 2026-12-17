# Autres recettes, rubriques modifiables et reçus antérieurs — conception

Date : 17/12/2026. Validé par l'utilisateur (« carte blanche »).

## Pourquoi

La comptabilité reçoit de l'argent qui ne vient pas de la scolarité d'un élève : d'abord le loyer
mensuel d'un locataire d'une partie des locaux, ensuite d'autres entrées (dons, ventes…). Aujourd'hui
la caisse rattache tout encaissement à un élève et le bilan du jour n'a pas de ligne pour une recette
hors élèves : ces sommes échappent au bilan et au calcul des espèces. Par ailleurs, un parent qui a
perdu le reçu papier d'un paiement fait avant l'application doit pouvoir en recevoir un vrai reçu.

Règle de classement retenue : on classe chaque entrée selon **qui paie et pour quoi**.
1. Un élève, pour sa scolarité : inchangé.
2. Un élève, pour autre chose : caisse, rattaché à l'élève ; la liste des rubriques s'enrichit dans Paramètres.
3. Quelqu'un d'autre (locataire, donateur…) : nouveau menu « Autres recettes ».

## Objectifs

- **Autres recettes** : saisir, imprimer un reçu numéroté, annuler (avec motif) une recette hors élèves ;
  elle entre dans le bilan du jour (total E, espèces ou chèque/Orange/Wave/virement).
- **Rubriques des élèves modifiables** : ajouter des rubriques « autres paiements » sans toucher au code.
- **Reçus antérieurs** : sur demande (reçu perdu), établir un vrai reçu numéroté pour un versement fait
  avant l'application, reproduisant la situation à la date du versement.

Non-objectifs : suivi des loyers dus par locataire (l'utilisateur sait ce qu'il doit, il encaisse) ;
comptabilité générale complète (plan comptable, grand livre) ; génération en masse des reçus antérieurs.

Anti-objectifs : un reçu qui ressemble à un original antidaté ; un bilan modifié les jours sans autre recette ;
pouvoir annuler un paiement repris de la fiche.

## Approches considérées

- Autres recettes : (retenu) table dédiée `OtherIncome`, construite comme les Dépenses, avec son reçu ;
  écarté : rendre l'élève facultatif sur `Payment`/`Receipt` (toutes les pages élèves, bilans, situations
  supposent un élève : risque de régression élevé).
- Reçus antérieurs : (retenu, choix utilisateur) vrai reçu numéroté dans une série distincte, vérifiable ;
  écarté : attestation non numérotée (non vérifiable) ; numéros du carnet papier (connus seulement pour le premier versement).

## Conception

### Autres recettes
- Menu « Autres recettes » (après Dépenses), page par jour comme Dépenses : liste du jour + formulaire.
- Champs : rubrique (liste modifiable dans Paramètres, défaut : Location des locaux, Dons et
  subventions, Ventes diverses, Autres recettes), reçu de (nom du payeur), désignation
  (ex. « Loyer de décembre 2026 »), montant, mode de paiement (Espèces, Chèque, Wave, Orange Money,
  Virement), référence / banque / émetteur pour un chèque, observations.
- Reçu A4 au format de l'école (variante « Autre »), bloc d'identité remplacé par « Reçu de » et
  « Rubrique » ; numéro dans la **série officielle** AAAAMMNNNN de la caisse ; QR de vérification.
- Annulation avec motif (barrée, sort du bilan), comme les dépenses.
- Bilan du jour : section « AUTRES RECETTES (H) » détaillée par rubrique, affichée seulement si H > 0 ;
  le libellé devient alors « TOTAL RECETTES (A+B+C+D+H) = (E) ». Les modes non-espèces vont dans
  Orange/Wave/Virement/Chèques (avec le payeur comme « profit » dans le résumé des chèques).
  Fichier Excel du bilan : une ligne par recette (nom = payeur, désignation = rubrique – désignation).
- Liste des Reçus : les reçus de recettes y figurent (type « Autre recette »), pour que la série reste continue.
- Page publique de vérification : reconnaît aussi ces reçus.
- Tableau de bord : le total encaissé du mois inclut les autres recettes.
- Libellé comptable suggéré (à confirmer par le comptable) : produits accessoires, SYSCOHADA compte 707.

### Rubriques des élèves modifiables
- Les 7 rubriques actuelles restent (elles alimentent des lignes fixes du bilan).
- Paramètres : liste de rubriques supplémentaires (texte libre). Elles apparaissent dans la caisse ;
  la ligne est enregistrée avec la rubrique `AUTRE` et son libellé ; au bilan, une ligne
  « AUTRES PRESTATIONS » dans C, affichée seulement si > 0.

### Reçus antérieurs
- Fiche de l'élève : section « Paiements antérieurs à l'application » = versements de la reprise
  regroupés par jour (et par type Scolarité / Transport), avec date, prestations, montant et bouton
  « Établir le reçu » ou lien vers le reçu déjà établi.
- Le reçu est un `Receipt` rattaché au paiement de reprise, numéro **A-AAAA-NNNN** (série distincte,
  jamais réutilisée), daté du jour du versement ; la situation imprimée est celle de ce jour
  (allocations jusqu'à ce jour). Mention imprimée : « Reçu établi le JJ/MM/AAAA pour un paiement du
  JJ/MM/AAAA, antérieur à l'application » + n° du reçu papier quand la fiche le donne.
  Mode de paiement : « Paiement enregistré sur la fiche de l'école ».
- Une seule fois par versement : un second clic renvoie au reçu existant.
- Les paiements de reprise ne peuvent pas être annulés (garde dans le domaine et masquage du bouton).
- Les listes de reçus et la vérification affichent la date du reçu (`issuedAt`), pas celle du paiement de reprise.

### Données
Ajouts seulement : valeur `AUTRE` de l'enum `AnnexRubric` ; table `OtherIncome` ; réglages
`otherIncomeRubrics` et `customAnnexRubrics` (JSON dans `AppSetting`). Le SQL est appliqué à Neon
à la main (le build Vercel ne pousse pas le schéma), après une branche de sauvegarde.

## Laissé au constructeur
Mise en page fine (vérifiée par capture), textes d'aide, tests unitaires des fonctions pures
(bilan, regroupement des versements, situation à date, numérotation).
