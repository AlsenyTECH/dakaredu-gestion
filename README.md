# DakarEDU Gestion

Économat du Complexe académique DakarEDU : encaissements de scolarité et de transport,
reçus officiels (Scolarité et Transport séparés, numérotation AAAAMMNNNN, QR de vérification)
et fiche Excel au format de l'école.

## Calendrier

10 mensualités : Juillet (mois d'avance) puis Octobre à Juin. Août et septembre sont rattachés à Juillet.

## Fiche Excel

`Fichier Excel > Télécharger la fiche Excel à jour` produit
`Tableau Frais d'écolage 2026-2027-SITUATION AU jj MOIS AAAA.xlsx` :

- **Feuille1** : copie conforme de la fiche de l'école (37 colonnes, mêmes en-têtes,
  Calibri 11, bordures fines, dates jj-mm-aaaa, ligne `FIN jj MOIS HHH` avec les totaux).
- **Transport** : suivi des 10 mois de transport.
- **Journal des reçus** : tous les reçus émis.

Le fichier se réimporte tel quel (test automatique `npm test`).

## Développement local

```bash
docker compose up -d        # PostgreSQL sur le port 5433
npm install
npx prisma db push
npm run db:seed             # comptes + élèves de démonstration
npm run dev
```

## Production

- Base : Neon, projet `dakaredu-gestion` (région Francfort).
- Hébergement : Vercel, projet `dakaredu-gestion` (fonctions en `fra1`).
- Les secrets de production sont dans `.env.production.local` (jamais commité).
  Les variables `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`
  sont déjà enregistrées dans le projet Vercel.

Mettre en ligne (depuis ce dossier) :

```bash
npx vercel login
npx vercel link --yes --project dakaredu-gestion
npx vercel deploy --prod
```

Mettre à jour le schéma de la base de production après une modification de `prisma/schema.prisma` :

```bash
# PowerShell
Get-Content .env.production.local | ForEach-Object { if ($_ -match '^([A-Z_]+)="(.*)"$') { Set-Item "env:$($matches[1])" $matches[2] } }
npx prisma db push
```
