# TODO — Dashboard HNO automatisé

## 1. Importer ou remplacer un classeur Excel — Terminé
- [x] L’utilisateur peut importer un fichier Excel pris en charge ou remplacer celui déjà chargé.
- [x] L’interface indique le fichier, l’état de chargement et les erreurs ; elle signale les fichiers non pris en charge et les données manquantes.
- [x] Les données importées sont traitées dans le navigateur et ne sont pas envoyées vers un serveur.

## 2. Afficher des indicateurs fidèles au classeur — Terminé
- [x] Les indicateurs proviennent exclusivement des données réellement présentes dans le classeur ; aucune donnée fictive n’est utilisée.
- [x] Les règles décrites dans le classeur sont respectées, notamment appels présentés = colonne J, appels répondus = colonne K, appels perdus = présentés moins répondus ; le CSAT hebdomadaire utilise les réponses valides selon les champs documentés.

## 3. Actualiser les graphiques après import et filtrage — Terminé
- [x] Les graphiques reflètent les données de la période et des filtres sélectionnés.
- [x] Chaque nouvel import ou remplacement recalcule automatiquement les indicateurs et graphiques.
- [x] Les filtres modifient de façon cohérente les indicateurs et les graphiques.

## 4. Rendre le tableau de bord clair et utilisable — Terminé
- [x] Présenter les indicateurs et tendances sans surcharger l’écran, avec des états explicites pour l’absence de données ou de colonnes reconnues.
- [x] Expliquer les champs nécessaires et les limites de rapprochement lorsqu’elles s’appliquent.
- [x] Adapter la mise en page aux écrans de bureau et mobiles.

## 5. Corriger la publication GitHub Pages — En cours
- [ ] Compiler le site React/Vite et placer les fichiers de production dans `docs/`.
- [ ] Charger les fichiers JavaScript, CSS et favicon correctement sous `/hno-dashboard/`.
- [ ] Configurer la source Pages sur `main /docs`, puis vérifier le déploiement réel.
