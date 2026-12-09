---
titre: Projet intégrateur AtlasLog — Groupe ZALS
version: v1.0
date: 2026-12-04
statut: architecture validée par le groupe, en attente de validation enseignant (voir [Registre-ecarts](99-Annexes/Registre-ecarts.md))
tags: [zals, atlaslog, index]
---

# Projet AtlasLog — Groupe ZALS (identifiant officiel : `{{GRPnn}}`)

> [!important] Comment lire ce coffre
> 1. Lire d'abord [Valeurs-de-reference](01-Architecture/Valeurs-de-reference.md) : c'est la **source unique** de toutes les adresses, noms, ports et tailles. Si une valeur diffère ailleurs, c'est la fiche de référence qui a raison.
> 2. Lire ensuite [Conventions-captures-commits](02-Playbook/Conventions-captures-commits.md) : elle explique les encadrés 📸 (capture pour le rapport) et 💾 (commit pour le dépôt) que vous trouverez dans chaque étape.
> 3. Suivre le playbook **dans l'ordre**. Ne jamais commencer un challenge avant la validation des socles, ni un bonus avant celle des challenges.

## Membres et rôles

| Membre | Rôle principal | PC (RAM) | VM hébergées |
|---|---|---|---|
| Soufiane | Identité (AD, GPO, PingCastle, BloodHound, Kerberoasting) | 32 Go | `atl-dc-{{GRPnn}}` |
| Louki | Réseau (OPNsense, WireGuard, NAT, Suricata) et SIEM | 16 Go | `atl-vpn-{{GRPnn}}`, `atl-siem-{{GRPnn}}`, `atl-admin-{{GRPnn}}` |
| Zakaria | Web, PostgreSQL, données (LUKS, bcrypt, sauvegardes) | 8 Go | `atl-web-{{GRPnn}}`, `atl-db-{{GRPnn}}` |
| Anouar | PKI, tests, Cloud AWS, K3s, Volatility | 32 Go | `atl-cli-{{GRPnn}}`, `atl-rca-{{GRPnn}}`, `atl-ica-{{GRPnn}}`, `atl-k3s-{{GRPnn}}` (bonus) |

## Documents

### 1. Architecture
- [Dossier-architecture](01-Architecture/Dossier-architecture.md) — dossier d'architecture sécurisée (livrable 1 du CdC)
- [Valeurs-de-reference](01-Architecture/Valeurs-de-reference.md) — adresses, noms, ports, tailles (source unique)

### 2. Playbook (ordre réel de construction)
- [Conventions-captures-commits](02-Playbook/Conventions-captures-commits.md) — **à lire avant toute étape**
- [P0-Preparation](02-Playbook/P0-Preparation.md) — inventaire, VMware, création des VM, dépôt Git, coffre à secrets
- [P1-Reseau-socle](02-Playbook/P1-Reseau-socle.md) — OPNsense, WireGuard, PKI, HTTPS, publication, Suricata, matrice de flux
- [P2-Systemes-socle](02-Playbook/P2-Systemes-socle.md) — Lynis, SSH, services, sudo
- [P3-Donnees-socle](02-Playbook/P3-Donnees-socle.md) — LUKS, bcrypt, sauvegardes 3-2-1
- [P4-Virtualisation-socle](02-Playbook/P4-Virtualisation-socle.md) — segmentation, inventaire, politique de snapshots
- [P5-Identite-socle](02-Playbook/P5-Identite-socle.md) — GPO, tiering, NTLMv1, PingCastle
- [P6-Cloud-socle](02-Playbook/P6-Cloud-socle.md) — bucket, VPC, CloudTrail
- [C-Challenges](02-Playbook/C-Challenges.md) — tous les challenges (SIEM, Zero Trust, AppArmor, CIS, masquage, LUKS, Kerberoasting, BloodHound, IAM, secrets, Prowler, **Volatility en dernier**)
- [B-Bonus](02-Playbook/B-Bonus.md) — tous les bonus (**Volatility / réponse à incident en dernier**)

### 3. Équipe et dépôt
- [Taches-par-membre](03-Equipe-et-depot/Taches-par-membre.md) — backlog complet (responsable, relecteur, dépendances, critère, preuve)
- [Depot-GitHub](03-Equipe-et-depot/Depot-GitHub.md) — arborescence, branches, commits, PR, revue croisée, secrets, modèles

### 4. Rapport d'audit
- [Modele-rapport-audit](04-Rapport-audit/Modele-rapport-audit.md) — structure du livrable 2 du CdC, prête à remplir

### Annexes
- [Registre-ecarts](99-Annexes/Registre-ecarts.md) — écarts au cahier des charges et questions à l'enseignant
- [Checklist-nommage](99-Annexes/Checklist-nommage.md) — annexe exigée par le CdC §10

## Ordre des jalons

| Jalon | Contenu | Pages du playbook |
|---|---|---|
| J0 | Préparation, VM créées, dépôt, écarts envoyés à l'enseignant | [P0-Preparation](02-Playbook/P0-Preparation.md) |
| J1 | PKI + tunnels WireGuard opérationnels | [P1-Reseau-socle](02-Playbook/P1-Reseau-socle.md) §1 à §6 |
| J2 | Suricata, matrice de flux, segmentation | [P1-Reseau-socle](02-Playbook/P1-Reseau-socle.md) §7 à §9, [P4-Virtualisation-socle](02-Playbook/P4-Virtualisation-socle.md) §1 |
| J3 | Durcissement + Lynis | [P2-Systemes-socle](02-Playbook/P2-Systemes-socle.md) |
| J4 | LUKS, bcrypt, 3-2-1 | [P3-Donnees-socle](02-Playbook/P3-Donnees-socle.md) |
| J5 | Dossier virtualisation | [P4-Virtualisation-socle](02-Playbook/P4-Virtualisation-socle.md) |
| J6 | AD durci, PingCastle, IAM cloud | [P5-Identite-socle](02-Playbook/P5-Identite-socle.md), [P6-Cloud-socle](02-Playbook/P6-Cloud-socle.md) |
| J7 | Challenges, bonus, Prowler final, dépôt des livrables | [C-Challenges](02-Playbook/C-Challenges.md), [B-Bonus](02-Playbook/B-Bonus.md) |

> [!note] Légende utilisée partout
> - ⚠ **À VÉRIFIER** : valeur ou chemin d'interface qui dépend de la version installée. Vérifiez sur votre écran avant d'appliquer et corrigez la page si besoin (commit `docs:`).
> - `{{GRPnn}}` : identifiant fourni par l'enseignant (ex. `GRP03`). `{{nn}}` : son numéro seul (ex. `03`). `{{grpnn}}` : en minuscules (ex. `grp03`).
> - `<VAULT:nom>` : secret rangé dans le coffre KeePassXC, **jamais** écrit dans le dépôt.
