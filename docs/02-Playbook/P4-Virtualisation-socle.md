---
titre: P4 — Virtualisation (socle)
jalon: J5
exigences: P4-S1, P4-S2, P4-S3
tags: [zals, playbook, p4, socle]
---

# P4 — Virtualisation (socle)

> [!abstract] Objectif
> Le chapitre « Virtualisation » du dossier est complet et prouvé : réseaux virtuels distincts et isolation testée, hyperviseurs à jour et inventaire sans VM fantôme, politique de snapshots écrite et appliquée.

> [!note] Où est Volatility ?
> L'analyse mémoire (P4-C1) est un **challenge** : elle est placée **à la fin** de [C-Challenges](C-Challenges.md), comme demandé par le groupe.

| Étape | Responsable | Relecteur |
|---|---|---|
| P4-S1 segmentation | Louki | Soufiane |
| P4-S2 inventaire et versions | Anouar (consolidation), chaque membre pour son PC | Zakaria |
| P4-S3 politique de snapshots | Soufiane | Louki |

---

## P4-S1 — Segmentation des réseaux virtuels et isolation

La segmentation a été construite en P0-03 et P1 ; cette étape la **documente** et la **prouve**.

### 1. Schéma des réseaux virtuels (à insérer dans le dossier)

| Réseau virtuel | Type | Où | Zone | Isolation |
|---|---|---|---|---|
| VMnet2 | Host-only, sans adaptateur hôte, sans DHCP | PC Louki | MGMT (10.100.0.0/27) | seul OPNsense y est relié vers l'extérieur |
| Instance `wg-prod` | WireGuard (interface OPNsense WG_PROD) | overlay | PROD (10.100.0.32/27) | règles WG_PROD |
| Instance `wg-dmz` | WireGuard (WG_DMZ) | overlay | DMZ (10.100.0.64/27) | règles WG_DMZ |
| Instance `wg-ext` | WireGuard (WG_EXT) | overlay | EXT (10.100.0.160/27) | règles WG_EXT |
| VMnet8 | NAT VMware | chaque PC | aucune zone : **transport** uniquement | carte verrouillée (nftables / kill-switch) |

Figure à produire (draw.io ou Mermaid, `docs/figures/P4-reseaux-virtuels.png`) : les 4 PC, VMnet2 sur celui de Louki, VMnet8 sur chaque PC, les tunnels par zone vers OPNsense.

### 2. Test d'isolation (rejouer et capturer)

```powershell
# [atl-dc] (PROD) → MGMT
Test-Connection 10.100.0.3 -Count 2          # attendu : échec
Test-Connection 10.100.0.4 -Count 2          # attendu : échec
Test-NetConnection 10.100.0.2 -Port 443      # attendu : False (GUI OPNsense injoignable)
```

```bash
# [atl-web] (DMZ) → MGMT et PROD
ping -c2 -W2 10.100.0.3 ; nc -zw3 10.100.0.34 389     # attendu : échecs
```

Côté OPNsense : `Firewall → Log Files → Live View`, filtre source `10.100.0.34` : lignes **block** sur WG_PROD avec la description F19.

> [!example] 📸 CAPTURE `P4-S1-01` — Isolation (preuve exigée : ping refusé)
> **Quoi :** les tests ci-dessus et la ligne de blocage OPNsense correspondante (même horodatage).
> **Fichier :** `evidence/P4/P4-S1-01_atl-dc-{{GRPnn}}_AAAAMMJJ_soufiane.png` + `…_atl-vpn-…_louki.png`
> **Rapport :** chapitre Virtualisation, P4-S1.

> [!example] 📸 CAPTURE `P4-S1-02` — Schéma des réseaux virtuels
> **Fichier :** `docs/figures/P4-reseaux-virtuels.png`

---

## P4-S2 — Hyperviseurs à jour et inventaire

1. Chaque membre : `Help → Software Updates` (ou téléchargement de la dernière version), puis capture « About » datée (comme P0-02).
2. Chaque membre met à jour sa ligne de `inventory/vms.md` (état, snapshot courant, date).
3. Anouar compare l'inventaire avec la bibliothèque VMware de chaque PC : **toute VM présente dans VMware mais absente de l'inventaire est supprimée ou ajoutée avec justification** (« aucune VM fantôme »).

Modèle de section pour le rapport :

```markdown
| PC | Version VMware | Date de vérification | VM présentes | VM inventoriées | Écart |
|---|---|---|---|---|---|
| PC-LOUKI | 17.x.x | 2027-01-12 | 3 | 3 | aucun |
```

> [!example] 📸 CAPTURE `P4-S2-01` — Versions et bibliothèques
> **Quoi :** « About » + bibliothèque VMware de chaque PC.
> **Fichier :** `evidence/P4/P4-S2-01_PC-<PRENOM>_AAAAMMJJ_<prenom>.png`

> [!success] 💾 COMMIT
> **Message :** `docs(p4-s2): inventaire date des VM et versions des hyperviseurs`

---

## P4-S3 — Politique de snapshots (écrite et appliquée)

1. Soufiane rédige `virtualization/politique-snapshots.md` à partir de [Dossier-architecture — §26. Politique de snapshots (P4-S3)](../01-Architecture/Dossier-architecture.md) : durée de rétention, personnes autorisées, **pourquoi les snapshots sont sensibles**, interdiction de restaurer le DC.
2. Chaque membre applique la politique : `VM → Snapshot → Snapshot Manager`, supprimer les snapshots non conformes, renommer selon `AAAAMMJJ-<jalon>-<motif>`.
3. Ajouter un registre `virtualization/registre-snapshots.md` :

```markdown
| Date | VM | Nom du snapshot | Avec mémoire ? | Auteur | Motif | Supprimé le |
|---|---|---|---|---|---|---|
| 2026-12-15 | atl-vpn-GRP03 | 20261215-J1-avant-wireguard | non | louki | avant config WG | 2026-12-22 |
```

> [!example] 📸 CAPTURE `P4-S3-01` — Snapshot Manager conforme
> **Quoi :** Snapshot Manager d'une VM par PC, noms conformes, 2 snapshots au maximum.
> **Fichier :** `evidence/P4/P4-S3-01_<vm>_AAAAMMJJ_<prenom>.png`

> [!success] 💾 COMMIT
> **Branche :** `docs/soufiane/p4-s3-snapshots` · **Message :** `docs(p4-s3): politique de snapshots et registre`

---

## ✅ Checklist de sortie de P4 (J5)

- [ ] Schéma des réseaux virtuels dans le dossier
- [ ] Isolation PROD → MGMT prouvée (ping refusé + journal)
- [ ] 4 versions VMware datées, inventaire sans VM fantôme
- [ ] Politique de snapshots écrite, registre tenu, snapshots conformes

Signature du relecteur : ______________ Date : ______
