# Journal de bord

### 2026-12-09 — préparation — Anouar

- **Fait :** installation d'`atl-cli` sur KVM/QEMU ; accès SSH depuis le PC hôte ; audit Lynis avant durcissement : 59/100 (271 tests). Capture et sortie complète conservées. Snapshot `20261209-J0-installation-propre` créé avant les mises à jour.
- **Décisions :** 4 vCPU, 4 Go de RAM et 25 Go de disque pour ce client de test. Nom définitif en attente de l'identifiant `GRPnn`.
- **Incidents :** le réseau NAT libvirt obtenait une adresse mais ne sortait pas vers Internet. La politique `FORWARD DROP` de Docker bloquait les paquets. Deux règles limitées à `virbr0` dans `DOCKER-USER` ont rétabli l'accès ; un service local sur le PC hôte les réapplique au démarrage.
- **Temps passé :** à renseigner par Anouar.
- **Prochaine étape :** revue de la preuve avec Louki, puis mises à jour et outils du client de test.

## Modèle d’entrée

### AAAA-MM-JJ — séance N — prénom

- **Fait :**
- **Décisions :**
- **Incidents :**
- **Temps passé :**
- **Prochaine étape :**
