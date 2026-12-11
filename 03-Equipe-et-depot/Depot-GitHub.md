---
titre: Dépôt GitHub — structure, conventions, secrets, preuves
tags: [zals, git, depot]
---

# Dépôt GitHub

## 1. Création

| Paramètre | Valeur |
|---|---|
| Nom | `zals-atlaslog` |
| Visibilité | **Privé** (CdC §5.2) |
| Membres | les 4 membres (rôle *Write*), Anouar *Admin* ; l'enseignant en lecture si demandé |
| Branche par défaut | `main` |
| Protection de `main` | `Settings → Branches → Add rule` : « Require a pull request before merging », « Require approvals : 1 », « Require review from Code Owners », « Do not allow bypassing », interdire les force-push |
| Sécurité | `Settings → Code security` : activer « Secret scanning » et « Push protection » si disponibles sur le compte ⚠ |

Chaque membre, sur son PC :

```bash
git config --global user.name  "Prenom Nom"          # nom réel (CdC §5.2)
git config --global user.email "adresse@exemple"
git clone git@github.com:<organisation>/zals-atlaslog.git
cd zals-atlaslog
pipx install pre-commit || pip install --user pre-commit
pre-commit install                                    # active gitleaks avant chaque commit
```

Installer gitleaks : binaire depuis `github.com/gitleaks/gitleaks/releases` (Windows : `winget install gitleaks` ⚠).

## 2. Arborescence complète

```text
zals-atlaslog/
├── README.md                         # présentation, membres, schéma, comment naviguer
├── CODEOWNERS -> .github/CODEOWNERS
├── vars/
│   └── group.yml                     # GRPnn, domaine, DN, noms : source unique pour les scripts
├── inventory/
│   ├── hosts.md                      # inventaire matériel des 4 PC
│   ├── vms.md                        # inventaire daté des VM (P4-S2)
│   └── wireguard-public-keys.md      # clés PUBLIQUES uniquement
├── docs/
│   ├── 01-architecture/              # dossier d'architecture (copie du coffre Obsidian) + export PDF/DOCX
│   ├── 02-playbook/                  # playbook (copie du coffre)
│   ├── 03-rapport-audit/             # rapport d'audit (livrable 2)
│   ├── figures/                      # schémas .drawio / .png numérotés
│   ├── journal-de-bord.md
│   ├── registre-ecarts.md
│   ├── checklist-nommage.md
│   └── decisions/                    # ADR : une décision = un fichier
├── network/
│   ├── opnsense/                     # aliases.md, rules-<interface>.md, nat-port-forward.md (captures + tableaux, PAS de config.xml)
│   ├── wireguard/                    # wg0.conf.example, README, rotation-log.md
│   └── suricata/                     # zals.rules, zals.xml, README
├── pki/
│   ├── openssl/                      # openssl-root.cnf, openssl-issuing.cnf, ext/*.ext
│   ├── public/                       # root.cert.pem, issuing.cert.pem, ca-chain.cert.pem
│   ├── csr/                          # demandes de certificats (publiques)
│   ├── issued/                       # certificats émis (publics)
│   ├── crl/                          # listes de révocation
│   └── README.md                     # cérémonies, registre des certificats émis
├── systems/
│   ├── hardening/ubuntu-baseline.sh
│   ├── firewall/                     # nftables-<vm>.conf, windows-dc.ps1
│   ├── ssh/                          # 99-zals.conf, issue.net, authorized_keys/*.pub
│   ├── sudo/10-zals
│   ├── services/<vm>.md
│   ├── lynis/{avant,apres}/<vm>.txt + remediations-<vm>.md
│   ├── apparmor/usr.sbin.nginx
│   └── cis/{check.sh,conformite.md}
├── web/
│   ├── app/{app.py,seed.py,requirements.txt,env.example,Dockerfile}
│   ├── nginx/atlaslog.conf
│   └── systemd/atlasapp.service
├── db/postgresql/{99-zals.conf,pg_hba.conf,schema.sql}
├── data/
│   ├── luks/{README.md,procedure-demarrage.md,exercice-perte-cle.md,crypttab.example}
│   └── backup/{zals-backup.sh,*.service,*.timer,restic.env.example,procedure-restauration.md}
├── virtualization/
│   ├── politique-snapshots.md
│   ├── registre-snapshots.md
│   └── forensics/{rapport-volatility.md,rapport-incident.md}
├── identity/
│   ├── ad/*.ps1, gpo/ (exports Backup-GPO)
│   ├── pingcastle/{avant,apres, remediations.md}
│   ├── bloodhound/{captures, README.md}      # PAS les zip SharpHound
│   └── kerberoasting/README.md
├── cloud/
│   ├── iam/, s3/, vpc/, cloudtrail/, scp/
│   └── prowler/{avant,apres, remediations.md}
├── siem/wazuh/{local_rules.xml,ossec-remote.xml,README.md}
├── k3s/*.yaml
├── tests/
│   ├── p1/{flows.sh,https.sh,suricata.sh,resultats-*.md}
│   └── ...
├── evidence/
│   ├── INDEX.md                      # exigence → preuve → auteur → date → statut
│   ├── P0/ P1/ P2/ P3/ P4/ P5/ P6/ BONUS/
├── tools/
│   ├── render.sh                     # remplace {{GRPnn}} etc. à partir de vars/group.yml
│   └── check_evidence.sh             # vérifie le nommage des preuves
└── .github/
    ├── CODEOWNERS
    ├── PULL_REQUEST_TEMPLATE.md
    └── ISSUE_TEMPLATE/{tache.md,incident.md}
```

### Responsables des dossiers (`.github/CODEOWNERS`)

```text
# Le propriétaire doit approuver toute modification de son dossier
/network/         @louki-github
/siem/            @louki-github
/identity/        @soufiane-github
/virtualization/  @soufiane-github
/web/  /db/  /data/  @zakaria-github
/systems/         @zakaria-github @louki-github
/pki/  /cloud/  /k3s/  /tests/  @anouar-github
/docs/  /evidence/  @anouar-github @louki-github
```

(Remplacer `*-github` par les vrais identifiants GitHub.)

## 3. Branches

| Type | Modèle | Exemple |
|---|---|---|
| Fonctionnalité / configuration | `feat/<prenom>/<id>-<sujet>` | `feat/louki/p1-s3-wireguard` |
| Correction | `fix/<prenom>/<id>-<sujet>` | `fix/zakaria/p3-s3-timer` |
| Documentation | `docs/<prenom>/<sujet>` | `docs/soufiane/p4-s3-snapshots` |
| Preuves / tests | `test/<prenom>/<id>-<sujet>` | `test/anouar/p1-s2-https` |
| Outillage | `chore/<prenom>/<sujet>` | `chore/anouar/p0-squelette` |

Une branche = une tâche du backlog. Durée de vie courte (quelques jours). Supprimée après le merge.

## 4. Commits

Format **Conventional Commits** avec l'identifiant d'exigence :

```text
<type>(<id-exigence>): <description à l'infinitif ou au présent, ≤ 72 caractères>

[corps facultatif : pourquoi, et pas seulement quoi]

Refs: #<numéro de l'issue>
```

Exemples :

```text
feat(p1-s5): ajoute les regles WG_DMZ F11 F14 F15
fix(p2-s2): corrige AllowGroups oublie sur atl-db
test(p3-s3): restauration complete depuis S3, md5 identique
docs(p4-s3): politique de snapshots v1
```

## 5. Gestion des secrets

### `.gitignore`

```gitignore
# --- Secrets : JAMAIS dans le dépôt ---
*.key
*.key.pem
private.key
private/
*.p12
*.pfx
*.kdbx
.env
*.env
!*.env.example
**/wg0.conf
!**/wg0.conf.example
*.cred
.google_authenticator
id_ed25519
id_rsa
*.hash
wordlist*.txt
# --- Exports sensibles ---
config-*.xml                 # export OPNsense
*.vmem
*.vmsn
*.vmss
*.raw
*.dmp
*.vmdk
*.zip                        # collectes SharpHound, archives
restic-*/
rca-backup-*
*luks-header*
# --- Outils ---
.obsidian/workspace*.json
__pycache__/
*.pyc
.venv/
```

### `.gitleaks.toml`

```toml
title = "ZALS gitleaks"
[extend]
useDefault = true

[[rules]]
id = "wireguard-private-key"
description = "Clé privée WireGuard"
regex = '''(?i)PrivateKey\s*=\s*[A-Za-z0-9+/]{42,43}='''

[[rules]]
id = "mot-de-passe-en-clair"
description = "Mot de passe réel à la place d'une référence <VAULT:...>"
regex = '''(?i)(password|passwd|secret)\s*[=:]\s*['"]?[^\s'"]{8,}'''
  # ⚠ syntaxe des exceptions par règle selon la version de gitleaks ([rules.allowlist] ou [[rules.allowlists]])
  [rules.allowlist]
  regexes = ['''<VAULT:''']

[allowlist]
paths = ['''pki/public/''', '''pki/issued/''', '''pki/csr/''', '''pki/crl/''']
```

### `.pre-commit-config.yaml`

```yaml
repos:
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.21.2            # ⚠ mettre la dernière version
    hooks:
      - id: gitleaks
```

### Règles

1. Tout secret vit dans `zals.kdbx` (KeePassXC), partagé hors dépôt.
2. Dans les fichiers versionnés, un secret est remplacé par `<VAULT:chemin>`.
3. **Si un secret est poussé par erreur** : le considérer comme compromis → le **changer immédiatement** (réécrire l'historique ne suffit pas : il a pu être copié), puis nettoyer l'historique (`git filter-repo`) et le noter dans le journal de bord.
4. Avant chaque jalon : `gitleaks detect --log-opts="--all"` sur tout l'historique (preuve P5-C3 / P6-C1).

## 6. Modèles GitHub

### `.github/ISSUE_TEMPLATE/tache.md`

```markdown
---
name: Tâche
about: Une ligne du backlog
title: "[ID] Titre de la tâche"
labels: tache
---
**ID backlog :** LO-02
**Exigence CdC :** P1-S3   **Niveau :** Socle / Challenge / Bonus
**Responsable :** @   **Relecteur :** @
**Dépend de :** #
**Page du playbook :** 02-Playbook/P1-Reseau-socle.md §3-4

### Critère d'acceptation
- [ ] …

### Preuves attendues
- [ ] evidence/P1/P1-S3-01_...
- [ ] evidence/INDEX.md mis à jour

### Temps passé
estimé : h · réel : h
```

### `.github/ISSUE_TEMPLATE/incident.md`

```markdown
---
name: Incident
about: Panne ou problème rencontré
labels: incident
---
**Date / heure :**   **VM / PC :**   **Rapporté par :**
**Symptôme :**
**Cause identifiée :**
**Correction :**
**Leçon / mise à jour du playbook :**
```

### `.github/PULL_REQUEST_TEMPLATE.md`

```markdown
## Quoi
Tâche : #   Exigence : P_-_

## Vérifications de l'auteur
- [ ] Les commandes ont été exécutées et le résultat attendu obtenu
- [ ] Les preuves sont nommées selon la convention et listées dans evidence/INDEX.md
- [ ] Le hostname est visible sur chaque capture, aucun secret visible
- [ ] `gitleaks protect --staged` : aucune fuite
- [ ] Le playbook est mis à jour si la procédure réelle diffère

## Vérifications du relecteur (revue croisée, CdC §5.2)
- [ ] J'ai relu les fichiers de configuration et je comprends chaque paramètre
- [ ] J'ai vérifié au moins une preuve (ou rejoué un test)
- [ ] Aucune valeur incohérente avec 01-Architecture/Valeurs-de-reference
```

### Modèle d'ADR (`docs/decisions/AAAA-MM-JJ-titre.md`)

```markdown
# ADR-NN — Titre
- **Date :**   **Statut :** proposé / accepté / remplacé
- **Contexte :** problème à résoudre
- **Options :** A, B, C (avantages, limites)
- **Décision :**
- **Conséquences :** ce que cela implique (écarts, risques, travail)
- **Validation enseignant :** nécessaire ? obtenue le ?
```

### Modèle d'entrée de journal de bord

```markdown
## 2026-12-15 — séance 3 — Louki
- **Fait :** instances wg-prod/wg-dmz, 3 peers sur 4
- **Décisions :** MTU 1380 sur atl-db (pertes constatées) — ADR-04
- **Incidents :** box redémarrée → IP publique changée → tunnels coupés 20 min (#12)
- **Temps :** 3 h 30
- **Prochaine étape :** peer atl-cli, NAT
```

## 7. Gestion des preuves

`evidence/INDEX.md` :

```markdown
| Exigence | Niveau | Preuve (fichier) | VM | Auteur | Date | Rapport (section) | Statut |
|---|---|---|---|---|---|---|---|
| P1-S1 | S | evidence/P1/P1-S1-03_atl-ica-GRP03_20261216_anouar.png | atl-ica | Anouar | 2026-12-16 | 2.1.1 | ✅ validée (Louki) |
```

`tools/check_evidence.sh` (contrôle du nommage avant chaque jalon) :

```bash
#!/usr/bin/env bash
# Vérifie que chaque fichier de evidence/ respecte : <ID>-<n>_<vm|PC-...>_<AAAAMMJJ>_<prenom>.<ext>
re='^(P[0-6]|BA|BB)(-[SCB]?[0-9]+)?-[0-9]{2}(-[A-Za-z_]+)?_[A-Za-z0-9.-]+_[0-9]{8}_(soufiane|louki|zakaria|anouar)\.(png|txt|html|csv|json|pdf)$'
fail=0
for f in $(find evidence -type f ! -name INDEX.md); do
  b=$(basename "$f"); [[ $b =~ $re ]] || { echo "NOM NON CONFORME : $f"; fail=1; }
  grep -q "$b" evidence/INDEX.md || echo "ABSENT DE INDEX.md : $f"
done
exit $fail
```

`tools/render.sh` (remplace les variables une fois `GRPnn` connu) :

```bash
#!/usr/bin/env bash
# Usage : tools/render.sh GRP03
G=$1; N=${G#GRP}; g=$(echo "$G" | tr '[:upper:]' '[:lower:]')
grep -rl --exclude-dir=.git -e '{{GRPnn}}' -e '{{nn}}' -e '{{grpnn}}' . | while read -r f; do
  sed -i "s/{{GRPnn}}/$G/g; s/{{nn}}/$N/g; s/{{grpnn}}/$g/g" "$f"
done
echo "Variables remplacées par $G / $N / $g"
```

## 8. Dépôt final (CdC §10)

1. Geler `main` (tag `v1.0-depot`).
2. Exporter le dossier d'architecture et le rapport d'audit en PDF.
3. Archive unique `atlas-groupe-{{nn}}.zip` : les deux PDF + `evidence/` + lien du dépôt (`LIEN-DEPOT.txt`).
4. Vérifier l'absence de secret dans l'archive (`gitleaks detect --no-git --source atlas-groupe-{{nn}}/`).
5. Cloud : supprimer ou couper toute ressource facturable (checklist dans `cloud/README.md`).
