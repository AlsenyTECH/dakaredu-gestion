# Caisse DakarEDU

Caisse du Complexe académique DakarEDU, utilisée par le comptable au quotidien :

- **Encaisser** : choisir un élève, cocher les mois, ajouter cantine, tenue ou autre rubrique,
  indiquer le mode de paiement (espèces, Orange Money, Wave, virement, chèque).
- **Reçus** : identiques au modèle Word de l'école (logo, mise en page, A4), avec tous les mois
  de l'année et la distinction « déjà payé » / « payé ce jour ». Historique et réimpression à tout moment.
- **Dépenses** et **chèques** du jour.
- **Bilan du jour** : identique au modèle Word, calculé automatiquement. Deux aperçus avant d'agir :
  le document à imprimer et le fichier Excel (construit avec le classeur même qui est téléchargé).
- **Situation de scolarité** d'un élève, d'une classe ou de toute l'école (frais généraux et mensualités :
  versé, arriérés à la date du jour, reste de l'année), à imprimer ou à télécharger en Excel, avec aperçu.
- **Fiche Excel** : téléchargée à jour au format exact de l'école (mêmes colonnes, mêmes en-têtes),
  plus la liste de transport.
- **Transport** : rechercher un élève et le cocher comme abonné.
- **Comptes** : chaque compte peut changer son mot de passe et créer d'autres comptes identiques.

Pas d'inscription : la liste des élèves vient de la fiche Excel de l'école (page Fiche Excel > Importer).

## Calendrier

10 mensualités : Juillet (mois d'avance) puis Octobre à Juin. Août et septembre sont rattachés à Juillet.

## En ligne

- Adresse : https://dakaredu-caisse.vercel.app (Vercel, projet `dakaredu-caisse`).
  Les fonctions tournent à Francfort (`fra1`, voir `vercel.json`), dans la même région que la base :
  chaque requête reste en Europe, d'où des pages rapides même aux heures d'affluence.
- Base : Neon, projet `dakaredu-gestion`, base `caisse` (région Francfort).
  La base `dakaredu_gestion` du même projet appartient à l'ancienne application ; elle n'est pas utilisée.
- Variables du projet Vercel : `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`.
- Construction Vercel : `prisma generate && next build` (la base est déjà en place).

Ancien hébergement, gardé en secours : https://dakaredu-caisse.netlify.app (même base, mêmes comptes).
Sa construction (`npm run build:netlify`) applique le schéma (`prisma db push`, qui refuse toute
perte de données), puis `prisma/deploy-init.ts` charge les données de reprise
`prisma/private/initial-data.sql` **uniquement si la base ne contient encore aucun compte**,
puis le seed complète l'année scolaire et les classes. Ce fichier de reprise contient des données
d'élèves : il n'est jamais versionné (`.gitignore`).

## Développement local

```bash
docker compose up -d        # PostgreSQL
npm install
npx prisma db push
LOM_INIT_PASSWORD="un-mot-de-passe-long" SEED_FICHE=chemin/vers/fiche.xlsx npm run db:seed
npm run dev
```

Sans `LOM_INIT_PASSWORD`, le seed tire un mot de passe provisoire au hasard et l'affiche une fois.
Le compte `lom` doit le changer à la première connexion.

## Tests

```bash
npm test
```

Les tests utilisent la base `dakaredu_test`. Le test de la fiche réelle lit
`tests/fixtures/private/fiche.xlsx` (non versionné) et est ignoré si le fichier est absent.
