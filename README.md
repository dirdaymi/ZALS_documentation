# AtlasLog — ZALS

Dépôt de travail du groupe ZALS pour le projet intégrateur de sécurité des infrastructures et du cloud.

## Par où commencer

1. Lire le [cahier des charges](docs/cahier_de_charges_projet_integrateur.pdf), puis l’[index du projet](docs/00-INDEX.md).
2. Utiliser les [valeurs de référence](docs/01-Architecture/Valeurs-de-reference.md) pour les noms, adresses, ports et tailles. `{{GRPnn}}` sera remplacé après réception de l’identifiant officiel.
3. Lire les [conventions de captures et de commits](docs/02-Playbook/Conventions-captures-commits.md) avant de commencer une tâche.
4. Consulter les [tâches par membre](docs/03-Equipe-et-depot/Taches-par-membre.md), puis suivre le playbook dans l’ordre.

## Guides

| Partie | Document |
|---|---|
| Architecture | [Dossier d’architecture](docs/01-Architecture/Dossier-architecture.md) |
| Préparation | [P0 — Préparation](docs/02-Playbook/P0-Preparation.md) |
| Réseau | [P1 — Réseau](docs/02-Playbook/P1-Reseau-socle.md) |
| Systèmes | [P2 — Systèmes](docs/02-Playbook/P2-Systemes-socle.md) |
| Données | [P3 — Données](docs/02-Playbook/P3-Donnees-socle.md) |
| Virtualisation | [P4 — Virtualisation](docs/02-Playbook/P4-Virtualisation-socle.md) |
| Identité | [P5 — Identité](docs/02-Playbook/P5-Identite-socle.md) |
| Cloud | [P6 — Cloud](docs/02-Playbook/P6-Cloud-socle.md) |
| Suite | [Challenges](docs/02-Playbook/C-Challenges.md) · [Bonus](docs/02-Playbook/B-Bonus.md) |
| Équipe | [Backlog](docs/03-Equipe-et-depot/Taches-par-membre.md) · [Règles du dépôt](docs/03-Equipe-et-depot/Depot-GitHub.md) |
| Livrables | [Modèle du rapport d’audit](docs/04-Rapport-audit/Modele-rapport-audit.md) · [Registre des écarts](docs/99-Annexes/Registre-ecarts.md) · [Checklist de nommage](docs/99-Annexes/Checklist-nommage.md) |

Les guides proviennent du coffre de travail du groupe. Les liens entre notes ont été rendus cliquables sur GitHub. Chaque modification de procédure doit aussi être reportée dans la version de travail du coffre.

## Contribuer

- Une branche par tâche du [backlog](docs/03-Equipe-et-depot/Taches-par-membre.md).
- Une Pull Request relue par un autre membre avant intégration sur `main`.
- Les preuves vont dans `evidence/` et sont répertoriées dans [evidence/INDEX.md](evidence/INDEX.md).
- Le temps passé, les décisions et les incidents vont dans [docs/journal-de-bord.md](docs/journal-de-bord.md).
- Aucun mot de passe, clé privée, coffre KeePassXC ou export sensible n’entre dans Git. Utiliser `<VAULT:chemin>` dans les fichiers partagés.

Anouar utilise KVM/QEMU sur son PC après accord de l’enseignant ; les étapes VMware du playbook doivent être adaptées sur ce poste. La [décision KVM](docs/decisions/2026-12-09-kvm-anouar.md) précise les équivalences à vérifier.
