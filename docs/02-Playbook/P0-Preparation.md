---
titre: P0 — Préparation (jalon J0)
jalon: J0
tags: [zals, playbook, p0]
---

# P0 — Préparation (jalon J0)

> [!abstract] Objectif de la phase
> À la fin de P0 : chaque PC est inventorié, VMware est installé et à jour, toutes les VM du socle sont créées avec le bon nom et le bon système, le dépôt Git et le coffre à secrets existent, la box de Louki est prête, et le registre des écarts est envoyé à l'enseignant.

Lire d'abord [Conventions-captures-commits](Conventions-captures-commits.md).

> **PC d'Anouar :** KVM/QEMU avec virt-manager a été approuvé par l'enseignant selon Anouar. Pour les étapes VMware de ce playbook, utiliser les équivalents KVM détaillés dans la [décision KVM](../decisions/2026-12-09-kvm-anouar.md). Noter les versions et le réseau NAT libvirt dans `inventory/hosts.md` et conserver les captures demandées.

---

## P0-01 — Inventaire matériel de chaque PC

| | |
|---|---|
| **Exigence** | P4-S2 (inventaire), CdC §7.1 |
| **Responsable** | chaque membre pour son PC · **Relecteur** : Anouar (consolidation) |
| **Où** | PC hôte, PowerShell (Windows) |

**Commandes**

```powershell
# [PC hôte] PowerShell
Get-ComputerInfo -Property CsName, OsName, OsVersion, CsTotalPhysicalMemory, CsNumberOfLogicalProcessors
Get-PSDrive -PSProvider FileSystem | Select-Object Name, @{n='Libre(Go)';e={[math]::Round($_.Free/1GB,1)}}
(Get-CimInstance Win32_Processor).VirtualizationFirmwareEnabled   # doit afficher True
systeminfo | findstr /i "Hyper-V"
```

**Vérification** : virtualisation activée (`True`), au moins 60 Go libres, RAM conforme à [Valeurs-de-reference](../01-Architecture/Valeurs-de-reference.md).

> [!warning] Hyper-V et VMware
> Si Hyper-V, WSL2 ou « Sécurité basée sur la virtualisation » sont actifs, VMware fonctionne en mode dégradé (plus lent). Ce n'est pas bloquant, mais notez-le dans l'inventaire.

Remplir `inventory/hosts.md` dans le dépôt :

```markdown
| PC | Membre | OS | CPU logiques | RAM | Disque libre | VT-x | Hyper-V | Date |
|---|---|---|---|---|---|---|---|---|
| PC-LOUKI | Louki | Windows 11 | 12 | 16 Go | 210 Go | oui | non | 2026-12-08 |
```

> [!example] 📸 CAPTURE `P0-01-01` — Inventaire matériel
> **Quoi :** sortie complète des commandes ci-dessus (une capture par PC).
> **Fichier :** `evidence/P0/P0-01-01_PC-<PRENOM>_AAAAMMJJ_<prenom>.png`
> **Rapport :** annexe « Inventaire » + chapitre Virtualisation.

> [!success] 💾 COMMIT
> **Branche :** `docs/<prenom>/p0-inventaire` · **Fichiers :** `inventory/hosts.md`, capture · **Message :** `docs(p4-s2): inventaire materiel PC <prenom>`

---

## P0-02 — Installer VMware Workstation Pro

| | |
|---|---|
| **Exigence** | P4-S2 (hyperviseur à jour) |
| **Responsable** | chaque membre · **Relecteur** : Louki |
| **Où** | PC hôte |

**Étapes**
1. Télécharger VMware Workstation Pro (licence gratuite pour usage personnel) depuis le portail Broadcom (compte gratuit requis). ⚠ À VÉRIFIER : le chemin exact du téléchargement change souvent ; chercher « VMware Workstation Pro download » sur `support.broadcom.com`.
2. Installer avec les options par défaut, **décocher** « Join the Customer Experience Improvement Program ».
3. `Help → About VMware Workstation` : noter la version exacte.
4. `Edit → Preferences → Updates` : vérifier les mises à jour.
5. `Edit → Preferences → Workspace` : dossier des VM sur le disque le plus rapide (SSD), par ex. `D:\VMs\ZALS\`.

> [!example] 📸 CAPTURE `P0-02-01` — Version de l'hyperviseur
> **Quoi :** fenêtre « About » avec la version et la date.
> **Fichier :** `evidence/P4/P0-02-01_PC-<PRENOM>_AAAAMMJJ_<prenom>.png`
> **Rapport :** chapitre Virtualisation, P4-S2.

---

## P0-03 — Réseaux virtuels VMware

### P0-03a — PC de Louki : créer VMnet2 (LAN MGMT)

| | |
|---|---|
| **Exigence** | P4-S1 |
| **Responsable** | Louki · **Relecteur** : Anouar |
| **Où** | PC de Louki, `Edit → Virtual Network Editor` (bouton « Change Settings », droits administrateur) |

**Étapes**
1. `Add Network…` → `VMnet2`.
2. Type : **Host-only**.
3. **Décocher** « Connect a host virtual adapter to this network » (le PC de Louki ne doit pas être dans la zone MGMT).
4. **Décocher** « Use local DHCP service to distribute IP address to VMs ».
5. Subnet IP : `10.100.0.0` · Subnet mask : `255.255.255.224`.
6. `Apply`.

**Explication** : sans adaptateur hôte, seul OPNsense relie VMnet2 au reste du monde. Sans DHCP VMware, aucune adresse n'est distribuée « par surprise » : les adresses sont fixées à la main.

**Vérification** : sur le PC de Louki, `ipconfig` ne doit afficher **aucun** adaptateur `VMnet2`.

> [!example] 📸 CAPTURE `P0-03-01` — Configuration de VMnet2
> **Quoi :** Virtual Network Editor, VMnet2 sélectionné, cases décochées visibles. Plus la sortie `ipconfig` sans VMnet2.
> **Fichier :** `evidence/P4/P0-03-01_PC-LOUKI_AAAAMMJJ_louki.png`
> **Rapport :** chapitre Virtualisation, schéma des réseaux virtuels (P4-S1).

### P0-03b — Tous les PC : vérifier VMnet8 (NAT)

Sur chaque PC, ouvrir le Virtual Network Editor et noter le sous-réseau de **VMnet8** (ex. `192.168.153.0/24`) et l'adresse de sa passerelle/DNS VMware, qui est toujours **`.2`** (ex. `192.168.153.2`). Cette valeur sera utilisée dans les pare-feu locaux (`VMNAT_DNS`). Reporter dans `inventory/hosts.md`.

> [!warning] Conflit d'adresses
> Si le VMnet8 d'un PC ou le réseau de votre box utilise `10.100.0.x`, changez le sous-réseau VMnet8 (ex. `192.168.200.0`) **avant** de créer les VM.

---

## P0-04 — Coffre à secrets KeePassXC

| | |
|---|---|
| **Responsable** | Anouar · **Relecteur** : Soufiane |
| **Où** | PC de chaque membre |

**Étapes**
1. Installer KeePassXC (keepassxc.org) sur les 4 PC.
2. Anouar crée `zals.kdbx` : chiffrement AES-256 / KDF Argon2id, mot de passe maître de 5 mots aléatoires minimum (communiqué de vive voix).
3. Arborescence : `linux/`, `windows/`, `ad/`, `wg/`, `pki/`, `luks/`, `aws/`, `opnsense/`, `wazuh/`.
4. Le fichier est partagé par clé USB ou drive **personnel**. **Jamais** dans le dépôt Git.
5. Règle : chaque secret créé dans le playbook est saisi immédiatement dans le coffre avec le chemin `<VAULT:...>` indiqué.

> [!example] 📸 CAPTURE `P0-04-01` — Structure du coffre
> **Quoi :** arborescence des groupes KeePassXC (sans aucun mot de passe affiché).
> **Fichier :** `evidence/P0/P0-04-01_PC-ANOUAR_AAAAMMJJ_anouar.png`
> **Rapport :** section « Gestion des secrets ».

---

## P0-05 — Dépôt GitHub

Suivre intégralement [Depot-GitHub](../03-Equipe-et-depot/Depot-GitHub.md) §1 à §5 (création, protection de `main`, `.gitignore`, gitleaks, CODEOWNERS).

| | |
|---|---|
| **Responsable** | Anouar · **Relecteur** : Louki |

> [!success] 💾 COMMIT
> **Branche :** `chore/anouar/p0-squelette` · **Fichiers :** arborescence complète, `.gitignore`, `.gitleaks.toml`, `.pre-commit-config.yaml`, `CODEOWNERS`, modèles · **Message :** `chore(p0): squelette du depot et conventions`

---

## P0-06 — Box de Louki : DDNS, réservation et redirection

| | |
|---|---|
| **Exigence** | P1-S3 (prérequis) |
| **Responsable** | Louki · **Relecteur** : Zakaria |
| **Où** | interface d'administration de la box de Louki + navigateur |

**Étapes**
1. **Vérifier l'absence de CGNAT** : comparer l'adresse WAN affichée par la box avec celle de `https://ifconfig.me` (navigateur du PC de Louki). Si elles diffèrent ou si l'adresse de la box commence par `100.64.` à `100.127.`, il y a du CGNAT : **bloquant**, prévenir le groupe (repli : demander une IP publique au fournisseur, ou réseau local commun).
2. **DDNS** : créer un nom gratuit (ex. DuckDNS) → `{{DDNS_HUB}}`. Le jeton DDNS va dans `<VAULT:opnsense/ddns-token>`. La mise à jour automatique sera faite par OPNsense en P1-01.
3. **Réservation DHCP** : sera faite en P1-01 quand l'adresse MAC du WAN d'OPNsense sera connue → `{{WAN_HUB}}`.
4. **Redirection de ports** (à faire en P1-01, après la réservation) : UDP **51821 à 51824** → `{{WAN_HUB}}`.

> [!example] 📸 CAPTURE `P0-06-01` — Absence de CGNAT
> **Quoi :** IP WAN de la box et résultat d'ifconfig.me, identiques (masquer les 2 derniers octets dans le rapport).
> **Fichier :** `evidence/P1/P0-06-01_PC-LOUKI_AAAAMMJJ_louki.png`

---

## P0-07 — Créer les VM

> [!important] Règles communes à toutes les VM
> - Nom de la VM dans VMware **=** hostname **=** `atl-<role>-{{GRPnn}}`.
> - Taille, RAM, CPU : exactement [Valeurs-de-reference — §3. Inventaire des VM](../01-Architecture/Valeurs-de-reference.md).
> - `VM → Settings → Options → Shared Folders` : **Disabled**. `Guest Isolation` : décocher glisser-déposer et copier-coller (sauf atl-admin).
> - ISO : **Ubuntu Server 24.04 LTS** (ubuntu.com, vérifier la somme SHA256) ; **Windows Server 2022 Evaluation** (Microsoft Evaluation Center) ; **OPNsense** (opnsense.org, image `dvd`, amd64).
> - Snapshot `AAAAMMJJ-J0-installation-propre` à la fin de l'installation (politique : [Dossier-architecture — §26. Politique de snapshots (P4-S3)](../01-Architecture/Dossier-architecture.md)).

### P0-07a — Installation Ubuntu Server 24.04 (toutes les VM Linux)

Pendant l'installateur :

| Écran | Valeur |
|---|---|
| Langue / clavier | Français / clavier de votre PC |
| Type d'installation | Ubuntu Server (**pas** « minimized », sauf `atl-rca` et `atl-ica`) |
| Réseau | DHCP sur la carte NAT (sauf siem/admin : voir P0-07b) |
| Stockage | disque entier, LVM, **sans** chiffrement (LUKS est fait à part sur db en P3) |
| Profil | nom : `<prenom> <nom>` ; serveur : `atl-<role>-{{GRPnn}}` ; utilisateur : `<prenom>.{{nom}}` ; mot de passe → `<VAULT:linux/<vm>/<prenom>>` |
| SSH | **Installer OpenSSH server** (sauf `atl-rca` et `atl-ica`) ; ne pas importer de clé |
| Snaps proposés | **aucun** |

Après le premier démarrage, sur **chaque** VM Linux :

```bash
# [atl-<role>-{{GRPnn}}] en tant que <prenom>.{{nom}}
sudo timedatectl set-timezone Africa/Casablanca
sudo hostnamectl set-hostname atl-<role>-{{GRPnn}}     # contrôle : doit déjà être correct
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y open-vm-tools vim curl nftables chrony
# Invite de commande lisible : hostname en clair dans toutes les captures
echo 'PS1="\[\e[1;32m\]\u@\H\[\e[0m\]:\[\e[1;34m\]\w\[\e[0m\]\$ "' >> ~/.bashrc
source ~/.bashrc
hostnamectl ; ip -br a
```

**Explication** : `\H` affiche le hostname complet dans l'invite (règle CdC §6.2). `nftables` et `chrony` servent dans les phases suivantes.

> [!note] siem et admin n'ont pas Internet tant qu'OPNsense n'est pas installé
> Sur le PC de Louki : installer OPNsense **en premier** (P1-01), puis siem et admin. Pendant l'installation d'Ubuntu, choisir « Continue without network », puis faire la configuration P0-07b.

### P0-07b — Adresse fixe de atl-siem et atl-admin (VMnet2)

Les deux VM ont **une seule carte réseau, sur VMnet2**.

```bash
# [atl-siem-{{GRPnn}}] — adapter 10.100.0.3 → 10.100.0.4 pour atl-admin
ip -br link                   # repérer le nom de la carte (souvent ens33) ⚠
sudo tee /etc/netplan/01-zals.yaml >/dev/null <<'EOF'
network:
  version: 2
  ethernets:
    ens33:
      dhcp4: false
      addresses: [10.100.0.3/27]
      routes:
        - to: default
          via: 10.100.0.2
      nameservers:
        addresses: [10.100.0.2]
        search: [{{grpnn}}.atlaslog.local]
EOF
sudo chmod 600 /etc/netplan/01-zals.yaml
sudo rm -f /etc/netplan/50-cloud-init.yaml
sudo netplan apply
ip -br a ; ip route
```

**Vérification** (après P1-01) : `ping -c3 10.100.0.2` répond ; `resolvectl status` montre `10.100.0.2`.

`atl-admin` : installer ensuite un bureau léger et les outils :

```bash
# [atl-admin-{{GRPnn}}]
sudo apt install -y xfce4 xfce4-terminal lightdm
sudo snap install firefox      # sur Ubuntu 24.04, Firefox est distribué en snap
sudo apt install -y openssh-client nmap git python3-pip ldap-utils smbclient
sudo reboot
```

### P0-07c — atl-rca et atl-ica (PKI hors ligne)

- Installation Ubuntu Server « minimized », **sans** OpenSSH.
- Installer **avec** une carte réseau NAT (pour les mises à jour et `openssl`), puis :

```bash
# [atl-rca-{{GRPnn}}] puis [atl-ica-{{GRPnn}}]
sudo apt update && sudo apt full-upgrade -y && sudo apt install -y openssl vim
sudo poweroff
```

- VMware : `VM → Settings → Network Adapter → Remove`. **La VM n'a plus aucune carte réseau.**
- `VM → Settings → Hardware → Add → USB Controller` (pour la clé USB de transfert).

> [!example] 📸 CAPTURE `P0-07-01` — VM PKI sans carte réseau
> **Quoi :** fenêtre « Virtual Machine Settings » de `atl-rca` et `atl-ica`, sans « Network Adapter ».
> **Fichier :** `evidence/P1/P0-07-01_atl-rca-{{GRPnn}}_AAAAMMJJ_anouar.png`
> **Rapport :** P1-S1 (« racine hors ligne »).

### P0-07d — atl-dc (Windows Server 2022)

| Paramètre | Valeur |
|---|---|
| Édition | Windows Server 2022 Standard Evaluation (**Desktop Experience**) |
| Carte réseau | NAT |
| Mot de passe Administrator | `<VAULT:windows/dc/administrator>` (≥ 16 caractères) |

```powershell
# [atl-dc] PowerShell administrateur
Rename-Computer -NewName "atl-dc-{{GRPnn}}" -Restart
# après redémarrage
Set-TimeZone -Id "Morocco Standard Time"
Install-WindowsFeature -Name AD-Domain-Services, DNS -IncludeManagementTools
# NE PAS promouvoir maintenant : la promotion se fait en P1-05, une fois le tunnel WireGuard actif
```

> [!warning] Nom NetBIOS
> Windows limite le nom de machine à 15 caractères. `atl-dc-GRP03` en fait 12 : OK.

### P0-07e — Les autres VM

| VM | Particularité à l'installation |
|---|---|
| `atl-web` | rien de plus |
| `atl-db` | ajouter un **2e disque de 10 Go** (`VM → Settings → Add → Hard Disk`, SCSI, « Store as single file ») : volume LUKS en P3 |
| `atl-cli` | après installation : `sudo apt install -y nmap hydra curl wget openssl python3 git` puis `git clone https://github.com/drwetter/testssl.sh.git ~/testssl.sh` |

### P0-07f — Audit Lynis « AVANT » (à faire maintenant, sur chaque VM Linux)

> [!danger] Impossible à refaire plus tard
> Le CdC exige un rapport Lynis **avant** durcissement. Il doit être pris sur la VM fraîchement installée, **avant** P1 (qui ajoute déjà nftables et d'autres réglages).

Suivre [P2-Systemes-socle — §P2-S1a — Lynis « avant »](P2-Systemes-socle.md) sur chaque VM Linux dès la fin de son installation.

> [!example] 📸 CAPTURE `P0-07-02` — hostname de chaque VM
> **Quoi :** sortie `hostnamectl` et `ip -br a` dans le terminal de chaque VM (une capture par VM). Pour le DC : `hostname` et `ipconfig`.
> **Fichier :** `evidence/P0/P0-07-02_<vm>_AAAAMMJJ_<prenom>.png`
> **Rapport :** annexe Checklist de nommage.

---

## P0-08 — Inventaire des VM (P4-S2)

Créer `inventory/vms.md` (un responsable par VM met sa ligne à jour) :

```markdown
| VM | Rôle | PC | OS + version | vCPU | RAM | Disque | Zone | Adresse | État | Snapshot courant | Mis à jour le |
|---|---|---|---|---|---|---|---|---|---|---|---|
| atl-web-GRP03 | serveur web | PC-ZAKARIA | Ubuntu 24.04.x | 1 | 1 Go | 15 Go | DMZ | 10.100.0.66 | allumée | 20261210-J0-installation-propre | 2026-12-10 |
```

> [!example] 📸 CAPTURE `P0-08-01` — Bibliothèque VMware
> **Quoi :** panneau « Library » de VMware sur chaque PC, avec la liste des VM et leur état.
> **Fichier :** `evidence/P4/P0-08-01_PC-<PRENOM>_AAAAMMJJ_<prenom>.png`
> **Rapport :** P4-S2, « aucune VM fantôme ».

> [!success] 💾 COMMIT
> **Branche :** `docs/<prenom>/p0-inventaire-vm` · **Fichiers :** `inventory/vms.md`, captures · **Message :** `docs(p4-s2): inventaire des VM de <prenom>`

---

## P0-09 — Envoi du registre des écarts à l'enseignant

| | |
|---|---|
| **Responsable** | Louki · **Relecteur** : tout le groupe |

1. Exporter [Registre-ecarts](../99-Annexes/Registre-ecarts.md) en PDF.
2. L'envoyer avec le schéma de [Dossier-architecture — §6. Architecture physique](../01-Architecture/Dossier-architecture.md) et demander l'identifiant `GRPnn` (maquette réseau exigée au J0, CdC §11).
3. Consigner la réponse dans le registre (statut + date) et dans `docs/journal-de-bord.md`.
4. Dès réception de `GRPnn` : remplacer `{{GRPnn}}`, `{{nn}}`, `{{grpnn}}` dans tout le coffre (recherche/remplacement Obsidian ou `sed`), et **renommer les VM et hostnames déjà créés** si nécessaire.

> [!success] 💾 COMMIT
> **Message :** `docs(p0): registre des ecarts valide le AAAA-MM-JJ, identifiant GRPnn`

---

## ✅ Checklist de sortie de P0 (relue et signée par un autre membre)

- [ ] 4 inventaires matériels + version VMware (captures `P0-01`, `P0-02`)
- [ ] VMnet2 créé sur le PC de Louki, sans adaptateur hôte ni DHCP (`P0-03-01`)
- [ ] Coffre KeePassXC partagé, hors dépôt
- [ ] Dépôt GitHub créé, `main` protégée, gitleaks actif
- [ ] Pas de CGNAT chez Louki, DDNS créé
- [ ] Toutes les VM du socle créées, hostnames conformes (`P0-07-02`)
- [ ] `atl-rca` et `atl-ica` sans carte réseau (`P0-07-01`)
- [ ] `inventory/vms.md` à jour
- [ ] Registre des écarts envoyé ; `GRPnn` reçu

Signature du relecteur : ______________ Date : ______
