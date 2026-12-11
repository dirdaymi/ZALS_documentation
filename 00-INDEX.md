---
titre: Projet intégrateur AtlasLog — Groupe ZALS
version: v1.0
date: 2026-12-04
statut: architecture validée par le groupe, en attente de validation enseignant (voir [[Registre-ecarts]])
tags: [zals, atlaslog, index]
---

# Projet AtlasLog — Groupe ZALS (identifiant officiel : `{{GRPnn}}`)

> [!important] Comment lire ce coffre
> 1. Lire d'abord [[Valeurs-de-reference]] : c'est la **source unique** de toutes les adresses, noms, ports et tailles. Si une valeur diffère ailleurs, c'est la fiche de référence qui a raison.
> 2. Lire ensuite [[Conventions-captures-commits]] : elle explique les encadrés 📸 (capture pour le rapport) et 💾 (commit pour le dépôt) que vous trouverez dans chaque étape.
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
- [[Dossier-architecture]] — dossier d'architecture sécurisée (livrable 1 du CdC)
- [[Valeurs-de-reference]] — adresses, noms, ports, tailles (source unique)

### 2. Playbook (ordre réel de construction)
- [[Conventions-captures-commits]] — **à lire avant toute étape**
- [[P0-Preparation]] — inventaire, VMware, création des VM, dépôt Git, coffre à secrets
- [[P1-Reseau-socle]] — OPNsense, WireGuard, PKI, HTTPS, publication, Suricata, matrice de flux
- [[P2-Systemes-socle]] — Lynis, SSH, services, sudo
- [[P3-Donnees-socle]] — LUKS, bcrypt, sauvegardes 3-2-1
- [[P4-Virtualisation-socle]] — segmentation, inventaire, politique de snapshots
- [[P5-Identite-socle]] — GPO, tiering, NTLMv1, PingCastle
- [[P6-Cloud-socle]] — bucket, VPC, CloudTrail
- [[C-Challenges]] — tous les challenges (SIEM, Zero Trust, AppArmor, CIS, masquage, LUKS, Kerberoasting, BloodHound, IAM, secrets, Prowler, **Volatility en dernier**)
- [[B-Bonus]] — tous les bonus (**Volatility / réponse à incident en dernier**)

### 3. Équipe et dépôt
- [[Taches-par-membre]] — backlog complet (responsable, relecteur, dépendances, critère, preuve)
- [[Depot-GitHub]] — arborescence, branches, commits, PR, revue croisée, secrets, modèles

### 4. Rapport d'audit
- [[Modele-rapport-audit]] — structure du livrable 2 du CdC, prête à remplir

### Annexes
- [[Registre-ecarts]] — écarts au cahier des charges et questions à l'enseignant
- [[Checklist-nommage]] — annexe exigée par le CdC §10

## Ordre des jalons

| Jalon | Contenu | Pages du playbook |
|---|---|---|
| J0 | Préparation, VM créées, dépôt, écarts envoyés à l'enseignant | [[P0-Preparation]] |
| J1 | PKI + tunnels WireGuard opérationnels | [[P1-Reseau-socle]] §1 à §6 |
| J2 | Suricata, matrice de flux, segmentation | [[P1-Reseau-socle]] §7 à §9, [[P4-Virtualisation-socle]] §1 |
| J3 | Durcissement + Lynis | [[P2-Systemes-socle]] |
| J4 | LUKS, bcrypt, 3-2-1 | [[P3-Donnees-socle]] |
| J5 | Dossier virtualisation | [[P4-Virtualisation-socle]] |
| J6 | AD durci, PingCastle, IAM cloud | [[P5-Identite-socle]], [[P6-Cloud-socle]] |
| J7 | Challenges, bonus, Prowler final, dépôt des livrables | [[C-Challenges]], [[B-Bonus]] |

> [!note] Légende utilisée partout
> - ⚠ **À VÉRIFIER** : valeur ou chemin d'interface qui dépend de la version installée. Vérifiez sur votre écran avant d'appliquer et corrigez la page si besoin (commit `docs:`).
> - `{{GRPnn}}` : identifiant fourni par l'enseignant (ex. `GRP03`). `{{nn}}` : son numéro seul (ex. `03`). `{{grpnn}}` : en minuscules (ex. `grp03`).
> - `<VAULT:nom>` : secret rangé dans le coffre KeePassXC, **jamais** écrit dans le dépôt.
