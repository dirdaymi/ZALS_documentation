---
titre: P1 — Réseau et périmètre (socle)
jalons: J1, J2
exigences: P1-S1, P1-S2, P1-S3, P1-S4, P1-S5
tags: [zals, playbook, p1, socle]
---

# P1 — Réseau et périmètre (socle)

> [!abstract] Objectif
> À la fin de P1 : OPNsense route et filtre les 4 zones, toutes les VM sont reliées par WireGuard, l'AD répond, la PKI à deux niveaux a émis les certificats du web et du « VPN », le site n'est joignable qu'en HTTPS depuis `atl-cli` via le NAT, Suricata déclenche 6 règles personnalisées, et la matrice de flux est appliquée deux fois (OPNsense + pare-feu locaux) puis testée.

> [!danger] ⛔ NE PAS COMMENCER AVANT
> La checklist de sortie de [P0-Preparation](P0-Preparation.md) est signée.

| § | Étape | Responsable | Relecteur | Jalon |
|---|---|---|---|---|
| 1 | Installer OPNsense | Louki | Anouar | J1 |
| 2 | WAN, DDNS, box | Louki | Zakaria | J1 |
| 3 | Instances WireGuard | Louki | Anouar | J1 |
| 4 | Peers : VM Linux et DC | propriétaire de chaque VM | Louki | J1 |
| 5 | DNS, NTP et promotion AD | Louki + Soufiane | Zakaria | J1 |
| 6 | PKI à deux niveaux | Anouar | Louki | J1 |
| 7 | HTTPS sur atl-web | Zakaria | Anouar | J1 |
| 8 | Publication (NAT) et atl-cli | Louki + Anouar | Zakaria | J1 |
| 9 | Suricata + 6 règles | Louki (tests : Anouar) | Soufiane | J2 |
| 10 | Matrice de flux appliquée et testée | tous | Louki | J2 |

---

## §1 — Installer OPNsense (`atl-vpn-{{GRPnn}}`)

| | |
|---|---|
| **Exigence** | prérequis de P1-S3, P1-S4, P1-S5 ; écart E-01, E-02 |
| **Où** | PC de Louki |

### 1.1 Créer la VM

| Paramètre | Valeur |
|---|---|
| Guest OS | Other → FreeBSD 14 64-bit ⚠ (choisir la version FreeBSD la plus récente proposée) |
| vCPU / RAM / disque | 2 / **3 Go** / 40 Go |
| Carte 1 | **Bridged** sur la carte physique active de Louki (Wi-Fi ou Ethernet) — décocher « Replicate physical network connection state » |
| Carte 2 | **Custom : VMnet2** |
| ISO | `OPNsense-<version>-dvd-amd64.iso` |

### 1.2 Installation

1. Démarrer, se connecter avec `installer` / `opnsense` (identifiants de l'installateur, documentation OPNsense).
2. Choisir UFS (ou ZFS si > 4 Go de RAM : non), disque entier.
3. Définir le mot de passe root → `<VAULT:opnsense/root>`. Redémarrer, éjecter l'ISO.

### 1.3 Assignation des interfaces (console)

Dans le menu console :
- `1) Assign interfaces` : VLANs **non** ; WAN = `em0` (carte 1, Bridged) ; LAN = `em1` (carte 2, VMnet2). ⚠ Vérifier les adresses MAC dans `VM → Settings → Network Adapter → Advanced` pour ne pas inverser.
- `2) Set interface IP address` → LAN : `10.100.0.2`, masque `27`, **pas** de passerelle amont, **pas** de DHCP sur le LAN, pas d'IPv6.
- WAN : DHCP (adresse fournie par la box).

**Vérification** : la console affiche `LAN (em1) -> v4: 10.100.0.2/27` et une adresse WAN de la box.

### 1.4 Premier accès à la GUI depuis atl-admin

1. Allumer `atl-admin` (adresse 10.100.0.4, P0-07b), ouvrir Firefox : `https://10.100.0.2`.
2. Assistant : hostname `atl-vpn-{{GRPnn}}`, domaine `{{grpnn}}.atlaslog.local`, fuseau `Africa/Casablanca`, DNS : laisser vide (Unbound), **décocher** « Block RFC1918 Private Networks » sur le WAN, laisser « Block bogon networks » coché.
3. `System → Firmware → Status → Check for updates` : appliquer toutes les mises à jour, redémarrer.
4. `System → Access → Users` : créer `louki.{{nom}}` (groupe admins) → `<VAULT:opnsense/louki>` ; activer TOTP plus tard (bonus).
5. `System → Settings → Administration` : protocole HTTPS ; « Listen interfaces » = **LAN** uniquement ; désactiver l'accès SSH.

> [!example] 📸 CAPTURE `P1-01-01` — Tableau de bord OPNsense
> **Quoi :** page « Dashboard » (version, hostname `atl-vpn-{{GRPnn}}`, interfaces WAN et LAN). L'URL `https://10.100.0.2` visible.
> **Fichier :** `evidence/P1/P1-01-01_atl-vpn-{{GRPnn}}_AAAAMMJJ_louki.png`
> **Rapport :** P1, architecture du périmètre.

**Retour arrière** : snapshot `AAAAMMJJ-J1-opnsense-installe` (OPNsense n'est pas un DC : la restauration est autorisée).

---

## §2 — WAN, DDNS et box

### 2.1 Réservation et redirection sur la box

1. `Interfaces → Overview → WAN` : noter l'adresse MAC du WAN.
2. Box de Louki : réserver une IP fixe pour cette MAC → `{{WAN_HUB}}` (ex. 192.168.1.250). Redémarrer OPNsense ou renouveler le bail.
3. Box : rediriger **UDP 51821-51824** vers `{{WAN_HUB}}`.

### 2.2 DDNS dans OPNsense

1. `System → Firmware → Plugins` : installer `os-ddclient`. ⚠ À VÉRIFIER : nom du plugin dans votre version.
2. `Services → Dynamic DNS` : ajouter le compte (fournisseur choisi, nom `{{DDNS_HUB}}`, jeton `<VAULT:opnsense/ddns-token>`), méthode de détection de l'IP « interface + service web » (le WAN est privé, il faut l'IP publique).
3. Vérifier depuis n'importe quel PC : `nslookup {{DDNS_HUB}}` renvoie l'IP publique de la box de Louki.

### 2.3 Règle WAN pour les tunnels

`Firewall → Rules → WAN → Add` :

| Champ | Valeur |
|---|---|
| Action | Pass |
| Interface | WAN |
| Protocole | UDP |
| Source | any |
| Destination | WAN address |
| Port destination | 51821 à 51824 |
| Log | coché |
| Description | `F18 - tunnels WireGuard` |

> [!example] 📸 CAPTURE `P1-02-01` — Règle WAN
> **Quoi :** liste des règles WAN avec F18.
> **Fichier :** `evidence/P1/P1-02-01_atl-vpn-{{GRPnn}}_AAAAMMJJ_louki.png`

---

## §3 — Instances WireGuard sur OPNsense

| | |
|---|---|
| **Exigence** | P1-S3 |
| **Où** | GUI OPNsense depuis atl-admin |

> [!note] Rappel
> WireGuard est intégré à OPNsense (menu `VPN → WireGuard`). ⚠ À VÉRIFIER : dans les versions récentes, « Local » s'appelle « Instances » et « Endpoints » s'appelle « Peers ».

### 3.1 Créer les instances

`VPN → WireGuard → Instances → +` (une fois par ligne) :

| Name | Listen port | Tunnel address | Generate keypair | Disable routes |
|---|---|---|---|---|
| `wg-prod` | 51821 | 10.100.0.33/27 | oui | non |
| `wg-dmz` | 51822 | 10.100.0.65/27 | oui | non |
| `wg-ext` | 51823 | 10.100.0.161/27 | oui | non |

(`wg-app`, 51824, 10.100.0.129/27 : seulement en bonus.)

Pour chaque instance, copier la **clé publique** affichée dans `inventory/wireguard-public-keys.md` (les clés publiques ne sont pas secrètes). La clé privée reste dans OPNsense.

`VPN → WireGuard → General` : cocher **Enable WireGuard** → Apply.

### 3.2 Assigner les interfaces

`Interfaces → Assignments` : ajouter les périphériques `wg0`, `wg1`, `wg2` ⚠ (l'ordre suit la création) et les nommer `WG_PROD`, `WG_DMZ`, `WG_EXT`. Pour chacune : `Enable` coché, **IPv4 Configuration Type = None** (l'adresse est gérée par l'instance) ⚠ À VÉRIFIER selon la version.

**Explication** : assigner l'interface permet d'écrire des règles de pare-feu dédiées à chaque zone et d'y attacher Suricata.

### 3.3 Règles provisoires minimales

Tant que la matrice complète (§10) n'est pas appliquée, une interface WireGuard sans règle **bloque tout**. Créer dès maintenant les règles définitives suivantes (elles resteront) :

| Interface | Action | Source | Destination | Port | Description |
|---|---|---|---|---|---|
| WG_PROD | Pass | WG_PROD net | WG_PROD address | 53, 123 (TCP/UDP) | F09 |
| WG_PROD | Pass | WG_PROD net | ! RFC1918 (alias à créer : 10/8, 172.16/12, 192.168/16) | 80, 443 | F16 |
| WG_DMZ | Pass | WG_DMZ net | WG_DMZ address | 53, 123 | F09 |
| WG_DMZ | Pass | WG_DMZ net | ! RFC1918 | 80, 443 | F14 (restreint en §10) |
| LAN | Pass | LAN net | LAN address | 53, 123 | F09 |
| LAN | Pass | LAN net | ! RFC1918 | 80, 443 | F17 |
| LAN | Pass | 10.100.0.4 | any | ICMP | **T-ICMP provisoire** (tests §4) |

`Firewall → NAT → Outbound` : mode **Hybrid** ⚠, vérifier qu'une règle automatique traduit 10.100.0.0/24 vers l'adresse WAN.

---

## §4 — Peers WireGuard (chaque VM)

| | |
|---|---|
| **Exigence** | P1-S3 |
| **Responsables** | Soufiane (dc), Zakaria (web, db), Anouar (cli) ; Louki ajoute les peers dans OPNsense |

### 4.1 VM Linux (exemple : atl-web, à adapter avec le tableau)

| VM | Adresse | Instance / port | Passerelle et DNS |
|---|---|---|---|
| atl-web | 10.100.0.66/27 | wg-dmz / 51822 | 10.100.0.65 |
| atl-db | 10.100.0.67/27 | wg-dmz / 51822 | 10.100.0.65 |
| atl-cli | 10.100.0.162/27 | wg-ext / 51823 | 10.100.0.161 |

```bash
# [atl-web-{{GRPnn}}] en tant que zakaria.{{nom}}
sudo apt install -y wireguard
sudo -i
umask 077
wg genkey | tee /etc/wireguard/private.key | wg pubkey > /etc/wireguard/public.key
cat /etc/wireguard/public.key        # à transmettre à Louki (clé PUBLIQUE uniquement)
```

Louki crée le peer dans OPNsense : `VPN → WireGuard → Peers → +`

| Champ | Valeur (atl-web) |
|---|---|
| Name | `atl-web-{{GRPnn}}` |
| Public key | clé publique transmise |
| Allowed IPs | `10.100.0.66/32` |
| Endpoint address / port | vides (c'est la VM qui se connecte) |
| Instances | `wg-dmz` |
| Keepalive | 25 |

Puis `Apply`.

Sur la VM, créer `/etc/wireguard/wg0.conf` :

```ini
# /etc/wireguard/wg0.conf — [atl-web-{{GRPnn}}]   (droits 600, propriétaire root)
[Interface]
Address    = 10.100.0.66/27
PrivateKey = <contenu de /etc/wireguard/private.key>
# DNS : toutes les requêtes passent par OPNsense une fois le tunnel monté
PostUp     = resolvectl dns %i 10.100.0.65; resolvectl domain %i "~."; resolvectl default-route ens33 false
PostDown   = resolvectl revert %i; resolvectl default-route ens33 true

[Peer]
# OPNsense, instance wg-dmz
PublicKey           = <clé publique de l'instance wg-dmz>
Endpoint            = {{DDNS_HUB}}:51822
AllowedIPs          = 0.0.0.0/0
PersistentKeepalive = 25
```

```bash
# [atl-web-{{GRPnn}}] root
chmod 600 /etc/wireguard/wg0.conf
systemctl enable --now wg-quick@wg0
wg show
ip route ; ip rule
```

**Explication des paramètres**

| Paramètre | Rôle |
|---|---|
| `Address = …/27` | la VM se voit dans le réseau de sa zone |
| `AllowedIPs = 0.0.0.0/0` | **tout** le trafic (y compris Internet) entre dans le tunnel et passe par OPNsense ; `wg-quick` ajoute automatiquement une règle de routage pour que les paquets chiffrés vers le hub, eux, sortent par la carte NAT |
| `PersistentKeepalive = 25` | un paquet toutes les 25 s garde la « porte » ouverte dans la box du membre |
| `PostUp resolvectl …` | DNS de la zone (OPNsense) pour tous les noms ; la carte NAT (`ens33`) n'est plus utilisée pour le DNS, ce qui évite toute fuite de requêtes hors d'OPNsense |
| Côté OPNsense `/32` | cette clé ne peut utiliser **que** 10.100.0.66 (anti-usurpation) |

**Vérification**

```bash
wg show                         # "latest handshake: X seconds ago", transfer non nul
ping -c3 10.100.0.65            # la passerelle de la zone répond
curl -s https://ifconfig.me ; echo   # doit afficher l'IP publique de la box de LOUKI
```

> [!example] 📸 CAPTURE `P1-S3-01` — Tunnel actif sur la VM
> **Quoi :** `wg show` + `curl ifconfig.me` (IP de la box de Louki, 2 derniers octets masqués dans le rapport).
> **Fichier :** `evidence/P1/P1-S3-01_atl-web-{{GRPnn}}_AAAAMMJJ_zakaria.png` (une par VM : web, db, cli, dc)
> **Rapport :** P1-S3, preuve que chaque poste est relié et sort par OPNsense.

**Dépannage**

| Symptôme | Cause probable | Action |
|---|---|---|
| Pas de handshake | redirection UDP absente, DDNS faux, règle WAN absente | `nslookup {{DDNS_HUB}}` ; journal `Firewall → Log Files → Live View` filtré sur 5182x |
| Handshake mais pas de ping | règle provisoire absente sur l'interface WG | §3.3 |
| Internet ne marche plus | NAT sortant absent ou DNS | §3.3 NAT Outbound ; `resolvectl status wg0` |
| Pertes de paquets | MTU | ajouter `MTU = 1380` dans `[Interface]` |
| L'IP de la box de Louki change | le tunnel ne résout pas à nouveau le nom DDNS | `systemctl restart wg-quick@wg0` (ou script `reresolve-dns` fourni avec wireguard-tools ⚠) |

**Retour arrière** : `systemctl disable --now wg-quick@wg0`.

### 4.2 atl-dc (WireGuard pour Windows)

```powershell
# [atl-dc] — télécharger l'installeur depuis https://www.wireguard.com/install/ et l'installer
```

1. Ouvrir WireGuard → `Add Tunnel → Add empty tunnel…` : nom `wg-prod`. Une clé privée est générée ; **copier la clé publique** et la transmettre à Louki (peer `atl-dc-{{GRPnn}}`, Allowed IPs `10.100.0.34/32`, instance `wg-prod`).
2. Compléter la configuration :

```ini
[Interface]
PrivateKey = <générée automatiquement>
Address    = 10.100.0.34/27

[Peer]
PublicKey           = <clé publique de l'instance wg-prod>
Endpoint            = {{DDNS_HUB}}:51821
AllowedIPs          = 0.0.0.0/0
PersistentKeepalive = 25
```

3. Cocher **« Block untunneled traffic (kill-switch) »** : Windows refuse alors tout trafic hors tunnel. C'est le **verrouillage de la carte NAT** du DC.
4. `Activate`. Le tunnel est installé comme service Windows : il redémarre avec la VM.

```powershell
# [atl-dc] PowerShell administrateur
Get-Service WireGuardTunnel*        # Running, StartType Automatic
ping 10.100.0.33
& "C:\Program Files\WireGuard\wg.exe" show
```

> [!warning] Points délicats du DC derrière un tunnel ⚠ À VALIDER EN PREMIER
> - La carte NAT est en DHCP : la promotion AD affichera un avertissement, c'est normal.
> - Après la promotion (§5), empêcher le DC d'enregistrer l'adresse de sa carte NAT dans le DNS : propriétés de la carte NAT → IPv4 → Avancé → DNS → **décocher « Enregistrer les adresses de cette connexion dans le DNS »**.
> - Console DNS → propriétés du serveur → onglet Interfaces → **écouter uniquement sur 10.100.0.34**.
> - Vérifier : `nslookup atl-dc-{{GRPnn}}.{{grpnn}}.atlaslog.local` ne renvoie **que** 10.100.0.34.

### 4.3 Test inter-postes (preuve P1-S3)

Le CdC exige « ping et flux métier entre VM hébergées sur des postes différents ».

```bash
# [atl-admin-{{GRPnn}}] (PC Louki) → DC (PC Soufiane) et web (PC Zakaria)
ping -c4 10.100.0.34
ping -c4 10.100.0.66
```

Le **flux métier** sera démontré en §8 : `atl-cli` (PC Anouar) → OPNsense (PC Louki) → `atl-web` (PC Zakaria) → `atl-db` (PC Zakaria, via OPNsense).

**Capture Wireshark** (sur le PC de **Soufiane**, carte physique) pendant le ping :

1. Installer Wireshark sur le PC hôte.
2. Capturer sur la carte physique avec le filtre `udp port 51821`.
3. Ouvrir un paquet : seul un en-tête UDP + des données WireGuard (« Transport Data ») illisibles apparaissent. Aucun paquet ICMP en clair.

> [!example] 📸 CAPTURE `P1-S3-02` — Ping entre postes
> **Quoi :** les deux `ping` réussis depuis `atl-admin`.
> **Fichier :** `evidence/P1/P1-S3-02_atl-admin-{{GRPnn}}_AAAAMMJJ_louki.png`

> [!example] 📸 CAPTURE `P1-S3-03` — Trafic chiffré
> **Quoi :** Wireshark sur la carte physique du PC de Soufiane : protocole WireGuard, contenu chiffré, aucun ICMP visible.
> **Fichier :** `evidence/P1/P1-S3-03_PC-SOUFIANE_AAAAMMJJ_soufiane.png`
> **Rapport :** P1-S3 (« capture Wireshark montrant le trafic chiffré »).

> [!example] 📸 CAPTURE `P1-S3-04` — Vue OPNsense
> **Quoi :** `VPN → WireGuard → Status` : les 4 peers avec un handshake récent.
> **Fichier :** `evidence/P1/P1-S3-04_atl-vpn-{{GRPnn}}_AAAAMMJJ_louki.png`

> [!success] 💾 COMMIT
> **Branche :** `feat/louki/p1-s3-wireguard`
> **Fichiers :** `network/wireguard/wg0.conf.example` (avec `PrivateKey = <VAULT:...>`), `network/wireguard/README.md` (tableau des peers), `inventory/wireguard-public-keys.md`, captures
> **Message :** `feat(p1-s3): instances wg-prod, wg-dmz, wg-ext et peers`
> **Interdit :** toute ligne `PrivateKey =` contenant une vraie clé.

---

## §5 — DNS, NTP et promotion de l'AD

### 5.1 NTP sur OPNsense (Louki)

`Services → Network Time → General` : interfaces d'écoute **LAN, WG_PROD, WG_DMZ** (pas WG_EXT), serveurs amont : `0.ma.pool.ntp.org`, `1.pool.ntp.org` ⚠.

Sur chaque VM Linux :

```bash
# [VM Linux] — passerelle de la zone : .2 (MGMT), .65 (DMZ)
sudo sed -i 's/^pool /#pool /' /etc/chrony/chrony.conf
echo "server 10.100.0.65 iburst" | sudo tee /etc/chrony/sources.d/zals.sources
sudo systemctl restart chrony && chronyc sources -v
```

### 5.2 Promotion du DC (Soufiane)

> [!danger] ⛔ Prérequis
> Le tunnel `wg-prod` est actif et `ping 10.100.0.33` répond depuis le DC.

```powershell
# [atl-dc] PowerShell administrateur
Install-ADDSForest `
  -DomainName "{{grpnn}}.atlaslog.local" `
  -DomainNetbiosName "{{GRPnn}}" `
  -InstallDns `
  -SafeModeAdministratorPassword (Read-Host -AsSecureString "Mot de passe DSRM")   # → <VAULT:ad/dsrm>
# redémarrage automatique

# après redémarrage : redirecteur DNS vers OPNsense et heure
Set-DnsServerForwarder -IPAddress 10.100.0.33
w32tm /config /manualpeerlist:"10.100.0.33" /syncfromflags:manual /reliable:yes /update
Restart-Service w32time ; w32tm /resync ; w32tm /query /status
```

Puis appliquer l'encadré « Points délicats » du §4.2 (enregistrement DNS de la carte NAT, écoute du serveur DNS).

> [!danger] PingCastle « AVANT » : maintenant
> Le CdC exige un score PingCastle **avant** durcissement. Faire immédiatement [P5-Identite-socle — §P5-S4a — PingCastle « avant »](P5-Identite-socle.md), avant toute GPO ou tout changement de comptes.

Créer les enregistrements DNS des VM :

```powershell
$z = "{{grpnn}}.atlaslog.local"
@{ "atl-vpn-{{GRPnn}}"="10.100.0.2"; "atl-siem-{{GRPnn}}"="10.100.0.3"; "atl-admin-{{GRPnn}}"="10.100.0.4";
   "atl-web-{{GRPnn}}"="10.100.0.66"; "atl-db-{{GRPnn}}"="10.100.0.67" }.GetEnumerator() |
  ForEach-Object { Add-DnsServerResourceRecordA -ZoneName $z -Name $_.Key -IPv4Address $_.Value -CreatePtr }
Add-DnsServerPrimaryZone -NetworkId "10.100.0.0/24" -ReplicationScope Domain   # zone inverse, avant -CreatePtr si erreur
Get-DnsServerResourceRecord -ZoneName $z -RRType A
```

### 5.3 Unbound : relayer la zone AD (Louki)

1. `Services → Unbound DNS → General` : Enable ; interfaces d'écoute LAN, WG_PROD, WG_DMZ ; « DNSSEC » coché.
2. `Services → Unbound DNS → Query Forwarding` ⚠ (ou « Domain Overrides » selon la version) : domaine `{{grpnn}}.atlaslog.local` → serveur `10.100.0.34`.
3. Domaine inverse `0.100.10.in-addr.arpa` → `10.100.0.34`.
4. ⚠ Si la résolution échoue avec DNSSEC : ajouter le domaine dans les « domaines non sécurisés » (`domain-insecure`) — la zone `.local` interne n'est pas signée.
5. `Services → Unbound DNS → Access Lists` : autoriser 10.100.0.0/24.

**Vérification**

```bash
# [atl-web-{{GRPnn}}]
resolvectl query atl-dc-{{GRPnn}}.{{grpnn}}.atlaslog.local     # → 10.100.0.34
resolvectl query archive.ubuntu.com                              # → adresse publique
chronyc sources                                                  # ^* 10.100.0.65
```

> [!example] 📸 CAPTURE `P1-05-01` — Résolution interne et NTP
> **Quoi :** les trois commandes ci-dessus sur atl-web ; `w32tm /query /status` sur le DC.
> **Fichier :** `evidence/P1/P1-05-01_atl-web-{{GRPnn}}_AAAAMMJJ_zakaria.png` et `…_atl-dc-…_soufiane.png`

> [!success] 💾 COMMIT
> **Branche :** `feat/soufiane/p1-ad-dns` · **Fichiers :** `identity/ad/01-promotion.ps1`, `identity/ad/02-dns-records.ps1`, captures · **Message :** `feat(p1): promotion AD et zone DNS {{grpnn}}.atlaslog.local`

---

## §6 — PKI à deux niveaux (P1-S1)

| | |
|---|---|
| **Exigence** | P1-S1 |
| **Responsable** | Anouar · **Relecteur** : Louki · **Témoin de la cérémonie racine** : un autre membre (présent ou en visio) |
| **Où** | `atl-rca` et `atl-ica` (PC Anouar, **sans carte réseau**), clé USB de transfert |

> [!important] Principe
> Les clés privées des AC ne quittent jamais leur VM (sauf sauvegarde chiffrée). Les CSR et les certificats sont des **fichiers publics** : ils voyagent par clé USB et sont versionnés dans le dépôt (`pki/`).

### 6.1 Préparer la clé USB de transfert

Formater une clé USB en FAT32, nom `ZALS-PKI`. Pour la connecter à une VM : `VM → Removable Devices → <clé> → Connect`. Dans la VM :

```bash
lsblk                                   # repérer la clé, ex. /dev/sdb1
sudo mkdir -p /mnt/usb && sudo mount /dev/sdb1 /mnt/usb
# … copier …
sudo umount /mnt/usb                     # puis VM → Removable Devices → Disconnect
```

### 6.2 Cérémonie racine (`atl-rca`)

```bash
# [atl-rca-{{GRPnn}}] — VM sans carte réseau
sudo -i
mkdir -p /root/pki/root/{certs,crl,newcerts,private,csr}
cd /root/pki/root
chmod 700 private
touch index.txt ; echo 1000 > serial ; echo 1000 > crlnumber
```

Créer `/root/pki/root/openssl-root.cnf` (le fichier modèle est aussi dans le dépôt : `pki/openssl/openssl-root.cnf`) :

```ini
[ ca ]
default_ca = CA_root

[ CA_root ]
dir               = /root/pki/root
certs             = $dir/certs
crl_dir           = $dir/crl
new_certs_dir     = $dir/newcerts
database          = $dir/index.txt
serial            = $dir/serial
crlnumber         = $dir/crlnumber
private_key       = $dir/private/root.key.pem
certificate       = $dir/certs/root.cert.pem
crl               = $dir/crl/root.crl.pem
default_md        = sha256
default_days      = 1825
default_crl_days  = 180
preserve          = no
policy            = policy_strict
unique_subject    = no
copy_extensions   = none

[ policy_strict ]
organizationName        = match
organizationalUnitName  = match
commonName              = supplied

[ req ]
default_bits        = 4096
distinguished_name  = req_dn
string_mask         = utf8only
utf8                = yes
prompt              = no
default_md          = sha256
x509_extensions     = v3_root

[ req_dn ]
O  = Université Mundiapolis
OU = 3ALI-SEC-2627
CN = AtlasLog Root CA {{GRPnn}}

[ v3_root ]
subjectKeyIdentifier   = hash
authorityKeyIdentifier = keyid:always,issuer
basicConstraints       = critical, CA:true
keyUsage               = critical, keyCertSign, cRLSign

[ v3_issuing ]
subjectKeyIdentifier   = hash
authorityKeyIdentifier = keyid:always,issuer
basicConstraints       = critical, CA:true, pathlen:0
keyUsage               = critical, keyCertSign, cRLSign
```

```bash
# [atl-rca] root, dans /root/pki/root
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -aes-256-cbc \
  -out private/root.key.pem                      # passphrase → <VAULT:pki/root-passphrase>
chmod 400 private/root.key.pem
openssl req -config openssl-root.cnf -key private/root.key.pem \
  -new -x509 -days 3650 -extensions v3_root -out certs/root.cert.pem
openssl x509 -noout -text -in certs/root.cert.pem | head -30
openssl ca -config openssl-root.cnf -gencrl -out crl/root.crl.pem   # CRL racine (vide)
```

**Explication** : `-aes-256-cbc` chiffre la clé privée par une phrase de passe ; `pathlen:0` (dans `v3_issuing`) interdit à l'AC émettrice de créer d'autres AC ; `policy_strict` impose que les AC signées portent les mêmes O et OU.

**Sauvegarde de la clé racine** (dans la même session) :

```bash
# clé USB de SAUVEGARDE dédiée (pas la clé de transfert), conservée par Anouar
tar czf - -C /root/pki root | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 \
  -out /mnt/usb/rca-backup-$(date +%Y%m%d).tar.gz.enc        # passphrase → <VAULT:pki/rca-backup>
sha256sum /mnt/usb/rca-backup-*.enc
```

Copier `certs/root.cert.pem` et `crl/root.crl.pem` sur la clé de **transfert**. Éteindre `atl-rca`.

> [!example] 📸 CAPTURE `P1-S1-01` — Certificat racine
> **Quoi :** `openssl x509 -noout -subject -issuer -dates -ext basicConstraints,keyUsage -in certs/root.cert.pem` (sujet = émetteur, `CA:TRUE`, identifiant du groupe dans le CN).
> **Fichier :** `evidence/P1/P1-S1-01_atl-rca-{{GRPnn}}_AAAAMMJJ_anouar.png`

### 6.3 AC émettrice (`atl-ica`)

```bash
# [atl-ica-{{GRPnn}}] root
mkdir -p /root/pki/issuing/{certs,crl,newcerts,private,csr}
cd /root/pki/issuing ; chmod 700 private
touch index.txt ; echo 2000 > serial ; echo 2000 > crlnumber
```

`/root/pki/issuing/openssl-issuing.cnf` :

```ini
[ ca ]
default_ca = CA_issuing

[ CA_issuing ]
dir               = /root/pki/issuing
certs             = $dir/certs
crl_dir           = $dir/crl
new_certs_dir     = $dir/newcerts
database          = $dir/index.txt
serial            = $dir/serial
crlnumber         = $dir/crlnumber
private_key       = $dir/private/issuing.key.pem
certificate       = $dir/certs/issuing.cert.pem
crl               = $dir/crl/issuing.crl.pem
default_md        = sha256
default_days      = 397
default_crl_days  = 30
preserve          = no
policy            = policy_server
unique_subject    = no
copy_extensions   = none

[ policy_server ]
organizationName        = match
organizationalUnitName  = match
commonName              = supplied

[ req ]
default_bits        = 4096
distinguished_name  = req_dn
string_mask         = utf8only
utf8                = yes
prompt              = no
default_md          = sha256

[ req_dn ]
O  = Université Mundiapolis
OU = 3ALI-SEC-2627
CN = AtlasLog Issuing CA {{GRPnn}}

[ crl_ext ]
authorityKeyIdentifier = keyid:always
```

```bash
# [atl-ica] root, dans /root/pki/issuing
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -aes-256-cbc \
  -out private/issuing.key.pem                 # passphrase → <VAULT:pki/issuing-passphrase>
chmod 400 private/issuing.key.pem
openssl req -config openssl-issuing.cnf -new -key private/issuing.key.pem -out csr/issuing.csr.pem
cp csr/issuing.csr.pem /mnt/usb/
```

Sur `atl-rca` (allumée, clé de transfert connectée) :

```bash
# [atl-rca] root, dans /root/pki/root
cp /mnt/usb/issuing.csr.pem csr/
openssl ca -config openssl-root.cnf -extensions v3_issuing -days 1825 -notext \
  -in csr/issuing.csr.pem -out certs/issuing.cert.pem      # répondre y, y
openssl verify -CAfile certs/root.cert.pem certs/issuing.cert.pem     # → OK
cp certs/issuing.cert.pem /mnt/usb/ ; poweroff
```

Sur `atl-ica` :

```bash
cp /mnt/usb/issuing.cert.pem /mnt/usb/root.cert.pem /root/pki/issuing/certs/
cd /root/pki/issuing
cat certs/issuing.cert.pem certs/root.cert.pem > certs/ca-chain.cert.pem
openssl ca -config openssl-issuing.cnf -gencrl -out crl/issuing.crl.pem
```

> [!example] 📸 CAPTURE `P1-S1-02` — Chaîne racine → émettrice
> **Quoi :** `openssl verify -CAfile certs/root.cert.pem certs/issuing.cert.pem` → `OK` sur atl-rca ; sujet et émetteur de l'AC émettrice.
> **Fichier :** `evidence/P1/P1-S1-02_atl-rca-{{GRPnn}}_AAAAMMJJ_anouar.png`

### 6.4 Émettre les certificats serveur

**Étape A — CSR générée sur le serveur** (exemple : atl-web)

```bash
# [atl-web-{{GRPnn}}] root
mkdir -p /etc/nginx/tls && chmod 700 /etc/nginx/tls
openssl req -new -newkey rsa:2048 -nodes -utf8 \
  -keyout /etc/nginx/tls/atl-web.key.pem \
  -subj "/O=Université Mundiapolis/OU=3ALI-SEC-2627/CN=atl-web-{{GRPnn}}.{{grpnn}}.atlaslog.local" \
  -out /root/atl-web.csr.pem
chmod 600 /etc/nginx/tls/atl-web.key.pem
cat /root/atl-web.csr.pem      # la CSR est publique : la copier dans le dépôt pki/csr/
```

Pour le certificat « VPN » (GUI OPNsense) : `System → Trust → Certificates → +` → méthode « Create a Certificate Signing Request » ⚠, type RSA 2048, CN `atl-vpn-{{GRPnn}}.{{grpnn}}.atlaslog.local`, O, OU comme ci-dessus, SAN IP `10.100.0.2`. Exporter la CSR.

**Étape B — Signature sur `atl-ica`** (CSR apportée par clé USB depuis le dépôt)

Un fichier d'extensions par certificat (modèles dans `pki/openssl/`) :

```ini
# /root/pki/issuing/ext/atl-web.ext
basicConstraints       = CA:FALSE
keyUsage               = critical, digitalSignature, keyEncipherment
extendedKeyUsage       = serverAuth
subjectKeyIdentifier   = hash
authorityKeyIdentifier = keyid,issuer
subjectAltName         = DNS:atl-web-{{GRPnn}}.{{grpnn}}.atlaslog.local, DNS:www.{{grpnn}}.atlaslog.local
```

```ini
# /root/pki/issuing/ext/atl-vpn.ext
basicConstraints       = CA:FALSE
keyUsage               = critical, digitalSignature, keyEncipherment
extendedKeyUsage       = serverAuth
subjectKeyIdentifier   = hash
authorityKeyIdentifier = keyid,issuer
subjectAltName         = DNS:atl-vpn-{{GRPnn}}.{{grpnn}}.atlaslog.local, IP:10.100.0.2
```

```bash
# [atl-ica] root, dans /root/pki/issuing
cp /mnt/usb/atl-web.csr.pem /mnt/usb/atl-vpn.csr.pem csr/
openssl req -in csr/atl-web.csr.pem -noout -subject          # contrôle du DN avant signature
openssl ca -config openssl-issuing.cnf -extfile ext/atl-web.ext -days 397 -notext \
  -in csr/atl-web.csr.pem -out certs/atl-web.cert.pem
openssl ca -config openssl-issuing.cnf -extfile ext/atl-vpn.ext -days 397 -notext \
  -in csr/atl-vpn.csr.pem -out certs/atl-vpn.cert.pem
# PREUVE P1-S1
openssl verify -CAfile certs/root.cert.pem -untrusted certs/issuing.cert.pem certs/atl-web.cert.pem
openssl verify -CAfile certs/root.cert.pem -untrusted certs/issuing.cert.pem certs/atl-vpn.cert.pem
cp certs/atl-web.cert.pem certs/atl-vpn.cert.pem certs/ca-chain.cert.pem /mnt/usb/
```

**Dépannage** : `The organizationName field is different` → la CSR n'est pas en UTF-8 : refaire la CSR avec `-utf8` (le « é » d'Université doit être encodé de la même façon).

> [!example] 📸 CAPTURE `P1-S1-03` — `openssl verify` (preuve exigée par le CdC)
> **Quoi :** les deux `openssl verify` → `OK`.
> **Fichier :** `evidence/P1/P1-S1-03_atl-ica-{{GRPnn}}_AAAAMMJJ_anouar.png`
> **Rapport :** P1-S1, preuve principale.

> [!example] 📸 CAPTURE `P1-S1-04` — Arborescence de la PKI
> **Quoi :** `tree /root/pki` (ou `find /root/pki -maxdepth 2`) sur atl-ica **et** atl-rca ; la liste montre `private/` sans afficher le contenu des clés.
> **Fichier :** `evidence/P1/P1-S1-04_atl-ica-{{GRPnn}}_AAAAMMJJ_anouar.png`
> **Rapport :** P1-S1 (« arborescence de la PKI dans le dossier »).

### 6.5 Distribuer la confiance

```bash
# [toutes les VM Linux] root — root.cert.pem copié depuis le dépôt (pki/public/)
cp root.cert.pem /usr/local/share/ca-certificates/atlaslog-root-{{GRPnn}}.crt
update-ca-certificates
```

```powershell
# [atl-dc]
certutil -addstore -f Root C:\Temp\root.cert.pem
```

Firefox (atl-admin, atl-cli) : `Paramètres → Vie privée et sécurité → Certificats → Afficher les certificats → Autorités → Importer` → cocher « Confirmer cette AC pour identifier des sites web ».

OPNsense : `System → Trust → Authorities → +` → « Import an existing Certificate Authority » pour la racine **et** l'émettrice (**sans** clé privée). Puis `System → Trust → Certificates` → importer `atl-vpn.cert.pem` sur la CSR en attente. Enfin `System → Settings → Administration → SSL Certificate` = `atl-vpn`.

### 6.6 Révocation (procédure testée)

```bash
# [atl-ica] — émettre un certificat de test puis le révoquer
openssl req -new -newkey rsa:2048 -nodes -utf8 -keyout /tmp/test.key \
  -subj "/O=Université Mundiapolis/OU=3ALI-SEC-2627/CN=test-revoke.{{grpnn}}.atlaslog.local" -out csr/test.csr.pem
openssl ca -config openssl-issuing.cnf -extfile ext/atl-web.ext -days 30 -notext -in csr/test.csr.pem -out certs/test.cert.pem
openssl ca -config openssl-issuing.cnf -revoke certs/test.cert.pem -crl_reason superseded
openssl ca -config openssl-issuing.cnf -gencrl -out crl/issuing.crl.pem
openssl crl -in crl/issuing.crl.pem -noout -text | grep -A2 "Serial"
cat certs/ca-chain.cert.pem crl/issuing.crl.pem > /tmp/chain-crl.pem
openssl verify -crl_check -CAfile /tmp/chain-crl.pem certs/test.cert.pem      # → certificate revoked
openssl verify -crl_check -CAfile /tmp/chain-crl.pem certs/atl-web.cert.pem   # → OK
```

> [!example] 📸 CAPTURE `P1-S1-05` — Révocation
> **Quoi :** `certificate revoked` pour le test, `OK` pour atl-web.
> **Fichier :** `evidence/P1/P1-S1-05_atl-ica-{{GRPnn}}_AAAAMMJJ_anouar.png`

> [!success] 💾 COMMIT
> **Branche :** `feat/anouar/p1-s1-pki`
> **Fichiers :** `pki/openssl/openssl-root.cnf`, `pki/openssl/openssl-issuing.cnf`, `pki/openssl/ext/*.ext`, `pki/public/root.cert.pem`, `pki/public/issuing.cert.pem`, `pki/public/ca-chain.cert.pem`, `pki/crl/*.crl.pem`, `pki/csr/*.csr.pem`, `pki/issued/*.cert.pem`, `pki/README.md` (procédure + registre des certificats émis), captures
> **Message :** `feat(p1-s1): PKI racine hors ligne et AC emettrice, certificats web et vpn`
> **Interdit :** tout `*.key.pem`, `index.txt` peut être versionné (il ne contient que des sujets et numéros de série).

---

## §7 — HTTPS sur atl-web (P1-S2)

| | |
|---|---|
| **Exigence** | P1-S2 |
| **Responsable** | Zakaria · **Relecteur** : Anouar |
| **Où** | atl-web |

### 7.1 Application minimale (l'application complète arrive en P3)

```bash
# [atl-web-{{GRPnn}}] root
apt install -y nginx python3-venv
useradd --system --home /opt/atlasapp --shell /usr/sbin/nologin atlasapp
mkdir -p /opt/atlasapp && cd /opt/atlasapp
python3 -m venv venv && ./venv/bin/pip install flask gunicorn
cat > app.py <<'EOF'
from flask import Flask
app = Flask(__name__)
@app.get("/")
def index():
    return "AtlasLog - {{GRPnn}} - service web\n"
EOF
chown -R atlasapp:atlasapp /opt/atlasapp

cat > /etc/systemd/system/atlasapp.service <<'EOF'
[Unit]
Description=AtlasLog application (Gunicorn)
After=network-online.target

[Service]
User=atlasapp
Group=atlasapp
WorkingDirectory=/opt/atlasapp
ExecStart=/opt/atlasapp/venv/bin/gunicorn --bind 127.0.0.1:5000 --workers 2 app:app
Restart=on-failure
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/atlasapp

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload && systemctl enable --now atlasapp
ss -tlnp | grep 5000            # 127.0.0.1:5000 uniquement
```

### 7.2 nginx

Copier `atl-web.cert.pem` (clé USB/dépôt) et créer la chaîne servie (certificat serveur + AC émettrice) :

```bash
cat atl-web.cert.pem issuing.cert.pem > /etc/nginx/tls/atl-web.fullchain.pem
chmod 644 /etc/nginx/tls/atl-web.fullchain.pem
rm -f /etc/nginx/sites-enabled/default
```

`/etc/nginx/sites-available/atlaslog.conf` :

```nginx
# Port 8080 : uniquement la redirection vers HTTPS (publié en 80 par OPNsense)
server {
    listen 8080;
    server_name www.{{grpnn}}.atlaslog.local atl-web-{{GRPnn}}.{{grpnn}}.atlaslog.local;
    return 301 https://$host$request_uri;
}

# Port 8443 : HTTPS (publié en 443 par OPNsense)
server {
    listen 8443 ssl http2;
    server_name www.{{grpnn}}.atlaslog.local atl-web-{{GRPnn}}.{{grpnn}}.atlaslog.local;

    ssl_certificate     /etc/nginx/tls/atl-web.fullchain.pem;
    ssl_certificate_key /etc/nginx/tls/atl-web.key.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;
    ssl_prefer_server_ciphers off;
    ssl_session_tickets off;

    server_tokens off;
    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header Content-Security-Policy "default-src 'self'" always;

    location / {
        proxy_pass         http://127.0.0.1:5000;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto https;
    }
}
```

```bash
ln -s /etc/nginx/sites-available/atlaslog.conf /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
ss -tlnp | egrep '8080|8443|5000'
```

**Explication**

| Directive | Rôle |
|---|---|
| `return 301 https://$host$request_uri` | toute requête HTTP est redirigée ; `$host` = `www…` → le client revient sur le port 443 publié |
| `ssl_protocols TLSv1.2 TLSv1.3` | TLS 1.0 et 1.1 refusés (exigence CdC) |
| `listen 8443 ssl http2` | syntaxe de nginx 1.24 (version d'Ubuntu 24.04) |
| `proxy_pass http://127.0.0.1:5000` | l'application n'est jamais exposée au réseau |
| en-têtes `add_header` | HSTS, anti-clickjacking, anti-sniffing (aident Lynis et le CIS) |

Les tests et captures P1-S2 se font **depuis atl-cli** en §8.4, à travers la publication.

> [!success] 💾 COMMIT
> **Branche :** `feat/zakaria/p1-s2-nginx-tls` · **Fichiers :** `web/nginx/atlaslog.conf`, `web/systemd/atlasapp.service`, `web/app/app.py` · **Message :** `feat(p1-s2): nginx TLS 1.2+ sur 8443, redirection 8080, app sur localhost`

---

## §8 — Publication par port forwarding et atl-cli

### 8.1 Règles NAT (Louki)

`Firewall → NAT → Port Forward → +` (deux fois) :

| Champ | Règle 1 (HTTPS) | Règle 2 (HTTP) |
|---|---|---|
| Interface | WG_EXT | WG_EXT |
| Protocole | TCP | TCP |
| Source | `NET_EXT` | `NET_EXT` |
| Destination | WG_EXT address (10.100.0.161) | WG_EXT address |
| Port destination | 443 | 80 |
| Redirect target IP | 10.100.0.66 | 10.100.0.66 |
| Redirect target port | **8443** | **8080** |
| Description | `F12 publication HTTPS` | `F13 redirection HTTP` |
| Filter rule association | « Add associated filter rule » | idem |
| Log | coché | coché |

**Explication** : l'extérieur ne voit que 10.100.0.161:443 et :80. Les vrais ports (8443, 8080) et l'adresse du serveur ne sont jamais exposés. La règle de filtrage associée autorise le paquet **après** traduction (destination 10.100.0.66:8443).

> [!example] 📸 CAPTURE `P1-08-01` — Règles NAT
> **Quoi :** liste `Firewall → NAT → Port Forward` avec les deux règles.
> **Fichier :** `evidence/P1/P1-08-01_atl-vpn-{{GRPnn}}_AAAAMMJJ_louki.png`

### 8.2 atl-cli (Anouar)

Peer `wg-ext` comme au §4.1 (adresse 10.100.0.162/27, port 51823), **sans** les lignes `PostUp`/`PostDown` : la zone EXT n'a pas accès au DNS interne, `atl-cli` résout le nom du site par `/etc/hosts` (il joue un internaute dont le « DNS public » renvoie l'adresse publiée).

```bash
# [atl-cli-{{GRPnn}}] root — « DNS public » simulé
echo "10.100.0.161 www.{{grpnn}}.atlaslog.local" >> /etc/hosts
cp root.cert.pem /usr/local/share/ca-certificates/atlaslog-root-{{GRPnn}}.crt && update-ca-certificates
```

> [!note] atl-cli et Internet
> `atl-cli` n'a pas besoin d'Internet via OPNsense : ses outils sont installés en P0. Aucune règle WG_EXT vers Internet n'est créée (zone non fiable).

### 8.3 Flux métier complet (preuve P1-S3)

Avant l'application complète (P3), le « flux métier » est : `atl-cli` (PC Anouar) → OPNsense (PC Louki) → `atl-web` (PC Zakaria). En P3, il s'étend à `atl-db`.

### 8.4 Tests P1-S2 depuis atl-cli

```bash
# [atl-cli-{{GRPnn}}]
# 1. HTTP redirigé vers HTTPS
curl -sv http://www.{{grpnn}}.atlaslog.local/ 2>&1 | egrep "HTTP/|Location"
#    attendu : HTTP/1.1 301 Moved Permanently ; Location: https://www.{{grpnn}}.atlaslog.local/

# 2. HTTPS valide, chaîne de confiance vérifiée
curl -sv https://www.{{grpnn}}.atlaslog.local/ 2>&1 | egrep "SSL connection|subject:|issuer:|SSL certificate verify|HTTP/"
#    attendu : TLSv1.3 ; subject CN=atl-web-{{GRPnn}}… ; issuer AtlasLog Issuing CA {{GRPnn}} ; verify ok ; HTTP/2 200

# 3. TLS 1.0 / 1.1 refusés PAR LE SERVEUR
#    (l'openssl d'Ubuntu refuse lui-même TLS 1.1 : on abaisse son niveau de sécurité pour que le refus vienne bien du serveur)
openssl s_client -connect www.{{grpnn}}.atlaslog.local:443 -tls1_1 -cipher 'DEFAULT@SECLEVEL=0' </dev/null 2>&1 | head -5
openssl s_client -connect www.{{grpnn}}.atlaslog.local:443 -tls1   -cipher 'DEFAULT@SECLEVEL=0' </dev/null 2>&1 | head -5
#    attendu : "no protocols available" ou "alert protocol version" → échec de la négociation

# 4. Audit complet
~/testssl.sh/testssl.sh --protocols --server-defaults https://www.{{grpnn}}.atlaslog.local/ \
  | tee ~/P1-S2-03_testssl.txt
#    attendu : SSLv2/SSLv3/TLS1/TLS1.1 "not offered", TLS1.2 et TLS1.3 "offered"

# 5. Les vrais ports ne sont pas joignables depuis l'extérieur
nmap -Pn -p 22,5000,8080,8443 10.100.0.66
#    attendu : tous "filtered" (bloqués par OPNsense)
```

Puis dans Firefox (atl-cli ou atl-admin avec `/etc/hosts` identique) : ouvrir `http://www.{{grpnn}}.atlaslog.local` → redirection automatique vers `https://`, cadenas sans avertissement, cliquer sur le cadenas → certificat → chaîne `AtlasLog Root CA {{GRPnn}}` → `AtlasLog Issuing CA {{GRPnn}}` → `atl-web-{{GRPnn}}…`.

> [!example] 📸 CAPTURE `P1-S2-01` — Navigateur
> **Quoi :** barre d'adresse en https, cadenas, fenêtre du certificat avec la chaîne et le DN (O, OU, CN).
> **Fichier :** `evidence/P1/P1-S2-01_atl-cli-{{GRPnn}}_AAAAMMJJ_anouar.png`
> **Rapport :** P1-S2 (« capture navigateur : cadenas + certificat »).

> [!example] 📸 CAPTURE `P1-S2-02` — curl et refus TLS 1.0/1.1
> **Quoi :** sorties des tests 1, 2 et 3.
> **Fichier :** `evidence/P1/P1-S2-02_atl-cli-{{GRPnn}}_AAAAMMJJ_anouar.png` + `.txt`

> [!example] 📸 CAPTURE `P1-S2-03` — testssl
> **Quoi :** section « Testing protocols » de testssl.
> **Fichier :** `evidence/P1/P1-S2-03_atl-cli-{{GRPnn}}_AAAAMMJJ_anouar.png` + `.txt`

> [!example] 📸 CAPTURE `P1-S2-04` — Ports réels non exposés
> **Quoi :** sortie nmap (filtered).
> **Fichier :** `evidence/P1/P1-S2-04_atl-cli-{{GRPnn}}_AAAAMMJJ_anouar.png`

> [!success] 💾 COMMIT
> **Branche :** `test/anouar/p1-s2-https` · **Fichiers :** `tests/p1/https.sh` (les 5 tests), sorties `.txt`, captures, export des règles NAT (`network/opnsense/nat-port-forward.md`) · **Message :** `test(p1-s2): HTTPS seul, redirection et refus TLS 1.0/1.1 depuis EXT`

---

## §9 — Suricata en mode IDS (P1-S4)

| | |
|---|---|
| **Exigence** | P1-S4 |
| **Responsable** | Louki · **Tests** : Anouar (atl-cli) et Zakaria (atl-web) · **Relecteur** : Soufiane |

### 9.1 Activer Suricata

`Services → Intrusion Detection → Administration → Settings` :

| Champ | Valeur | Raison |
|---|---|---|
| Enabled | coché | |
| IPS mode | **décoché** | le CdC demande un IDS (détection, pas de blocage) |
| Promiscuous mode | coché | voir tout le trafic de l'interface |
| Pattern matcher | Hyperscan si disponible, sinon Aho-Corasick | performances |
| Interfaces | **WG_EXT, WG_DMZ** | segment exposé : trafic entrant d'EXT et trafic de la DMZ |
| Home networks | `10.100.0.0/27, 10.100.0.32/27, 10.100.0.64/27, 10.100.0.128/27` | EXT (10.100.0.160/27) devient `$EXTERNAL_NET` |
| Log level | Info | |
| Log package payload | coché | utile pour l'analyse |
| Enable syslog alerts / eve syslog | coché ⚠ | envoi vers le SIEM (challenge) |

> [!warning] Test de faisabilité prioritaire ⚠
> Vérifiez **dès maintenant** que Suricata capture sur les interfaces WireGuard (règle R1 ci-dessous). Si aucune alerte n'apparaît alors que le scan est visible dans le journal du pare-feu : repli = Suricata installé sur `atl-web` (RAM portée à 2 Go, à valider avec le groupe car le PC de Zakaria passe à 3 Go).

### 9.2 Les règles personnalisées

Fichier `network/suricata/zals.rules` (dans le dépôt, commenté) :

```text
# ZALS — règles Suricata personnalisées — groupe {{GRPnn}}
# Plage de SID réservée : 9100001-9100099

# R1 — Scan de ports SYN (type nmap -sS) : 20 SYN en 10 s depuis la même source
# Test : nmap -sS depuis atl-cli vers 10.100.0.64/27 et 10.100.0.161
alert tcp any any -> any any (msg:"ZALS-R1 Scan SYN type Nmap"; flow:stateless; flags:S,12; threshold:type both, track by_src, count 20, seconds 10; classtype:attempted-recon; sid:9100001; rev:1;)

# R2 — Brute force SSH : 5 ouvertures de connexion vers le port 22 en 60 s depuis la même source
# Test : hydra depuis atl-cli vers 10.100.0.66:22
alert tcp any any -> any 22 (msg:"ZALS-R2 Brute force SSH"; flow:to_server; flags:S,12; threshold:type both, track by_src, count 5, seconds 60; classtype:attempted-admin; sid:9100002; rev:1;)

# R3 — Exfiltration HTTP sortante volumineuse : POST dont le Content-Length dépasse 100 000 octets (6 chiffres ou plus)
# Test : POST de 2 Mo depuis atl-web vers un serveur HTTP sur atl-cli (règle de pare-feu temporaire)
alert http $HOME_NET any -> $EXTERNAL_NET any (msg:"ZALS-R3 Exfiltration HTTP POST volumineuse"; flow:to_server,established; http.method; content:"POST"; http.content_len; pcre:"/^[0-9]{6,}$/"; classtype:policy-violation; sid:9100003; rev:1;)

# R4 — Violation de zone : tentative d'accès depuis EXT vers MGMT
# Test : ping / nmap depuis atl-cli vers 10.100.0.2-4
alert ip $EXTERNAL_NET any -> 10.100.0.0/27 any (msg:"ZALS-R4 Acces EXT vers MGMT"; threshold:type limit, track by_src, count 1, seconds 60; classtype:policy-violation; sid:9100004; rev:1;)

# R5 — Traversée de répertoire dans l'URI (visible sur le port 80 en clair, avant la redirection)
# Test : curl --path-as-is "http://www…/../../etc/passwd"
alert http any any -> any any (msg:"ZALS-R5 Traversee de repertoire"; flow:to_server,established; http.uri.raw; content:"../"; classtype:web-application-attack; sid:9100005; rev:1;)

# R6 — Outil d'attaque web identifié par son User-Agent
# Test : curl -A "sqlmap/1.8" http://www…/
alert http any any -> any any (msg:"ZALS-R6 Outil d'attaque web (sqlmap)"; flow:to_server,established; http.user_agent; content:"sqlmap"; nocase; classtype:web-application-attack; sid:9100006; rev:1;)
```

> [!note] Limite assumée : le trafic HTTPS
> Suricata ne lit pas le contenu chiffré par TLS. R5 et R6 voient les requêtes **sur le port 80** (avant redirection). Sur le port 443, il ne voit que l'établissement TLS. À expliquer dans le rapport.

### 9.3 Charger les règles dans OPNsense ⚠ À VÉRIFIER

OPNsense charge les jeux de règles décrits par un fichier XML de métadonnées. Méthode documentée « custom rules » :

1. Sur `atl-admin`, servir le fichier temporairement : `cd ~/depot/network/suricata && python3 -m http.server 8000`, et ouvrir temporairement le port dans son pare-feu local : `sudo nft insert rule inet filter input ip saddr 10.100.0.2 tcp dport 8000 accept`. OPNsense initie lui-même la connexion : aucune règle OPNsense n'est nécessaire. Fermer le serveur et recharger `/etc/nftables.conf` après le téléchargement.
2. Sur OPNsense (console, option 8 « Shell ») :

```sh
# [atl-vpn] shell
cat > /usr/local/opnsense/scripts/suricata/metadata/rules/zals.xml <<'EOF'
<?xml version="1.0"?>
<ruleset documentation_url="https://github.com/<organisation>/zals-atlaslog">
    <location url="http://10.100.0.4:8000/" prefix="zals"/>
    <files>
        <file description="ZALS custom rules" url="http://10.100.0.4:8000/zals.rules">zals.rules</file>
    </files>
</ruleset>
EOF
```

3. `Services → Intrusion Detection → Administration → Download` : la ligne `zals.rules` apparaît → l'activer → `Download & Update Rules`.
4. Vérifier dans `Rules` : filtrer sur `ZALS` → 6 règles actives.

**Repli** si cette méthode ne fonctionne pas sur votre version : consulter la page « Intrusion Prevention System » de docs.opnsense.org (section sur les règles personnalisées) et documenter la méthode réellement utilisée dans `network/suricata/README.md`.

### 9.4 Tests réels (une capture par règle)

| Règle | Machine | Commande de test |
|---|---|---|
| R1 | atl-cli | `sudo nmap -sS -Pn -p 1-1000 10.100.0.66 10.100.0.161` |
| R2 | atl-cli | `printf 'a\nb\nc\nd\ne\nf\ng\nh\n' > /tmp/p.txt ; hydra -l test -P /tmp/p.txt -t 4 ssh://10.100.0.66` (les SYN répétés vers le port 22 suffisent à déclencher R2, même bloqués par le pare-feu) |
| R3 | atl-cli puis atl-web | voir ci-dessous |
| R4 | atl-cli | `ping -c3 10.100.0.3 ; nmap -Pn -p 22,443 10.100.0.2` |
| R5 | atl-cli | `curl --path-as-is -s "http://www.{{grpnn}}.atlaslog.local/../../etc/passwd"` |
| R6 | atl-cli | `curl -s -A "sqlmap/1.8#stable" http://www.{{grpnn}}.atlaslog.local/` |

**Test R3 (exfiltration)** — la DMZ n'a pas le droit de joindre EXT. On ouvre une **fenêtre de test** documentée :

1. Louki : règle WG_DMZ temporaire `Pass` `H_WEB` → `10.100.0.162` port 8000, description `TEST-R3 temporaire`, journalisée.
2. Anouar : `python3 -m http.server 8000` sur atl-cli (accepte les POST avec une erreur 501, sans importance : la requête est partie). Autoriser temporairement le port 8000 dans nftables de atl-cli.
3. Zakaria :

```bash
# [atl-web-{{GRPnn}}]
head -c 2000000 /dev/urandom > /tmp/exfil.bin
curl -s -X POST --data-binary @/tmp/exfil.bin http://10.100.0.162:8000/upload -o /dev/null -w "%{http_code}\n"
```

4. **Supprimer** la règle temporaire et la règle nftables ; rejouer le `curl` : il doit échouer (preuve que le pare-feu bloque aussi).

**Vérification des alertes** : `Services → Intrusion Detection → Alerts`, filtrer « ZALS ». Sur le shell OPNsense : `grep ZALS /var/log/suricata/eve.json | tail` ⚠ (chemin selon version).

> [!example] 📸 CAPTURE `P1-S4-01` à `P1-S4-06` — Une alerte par règle
> **Quoi :** pour chaque règle : la commande de test dans le terminal de atl-cli (ou atl-web) **et** l'alerte correspondante dans OPNsense (horodatage, SID, source, destination).
> **Fichiers :** `evidence/P1/P1-S4-0<n>_atl-vpn-{{GRPnn}}_AAAAMMJJ_louki.png` + `_atl-cli-…_anouar.png`
> **Rapport :** P1-S4, un tableau « règle → test → alerte ».

> [!example] 📸 CAPTURE `P1-S4-07` — Extrait eve.json
> **Quoi :** 6 lignes `eve.json` (une par SID) ou export CSV des alertes.
> **Fichier :** `evidence/P1/P1-S4-07_atl-vpn-{{GRPnn}}_AAAAMMJJ_louki.txt`

> [!success] 💾 COMMIT
> **Branche :** `feat/louki/p1-s4-suricata` · **Fichiers :** `network/suricata/zals.rules`, `network/suricata/zals.xml`, `network/suricata/README.md` (paramètres + tableau des tests), `tests/p1/suricata.sh`, preuves · **Message :** `feat(p1-s4): Suricata IDS sur WG_EXT/WG_DMZ et 6 regles testees`

---

## §10 — Matrice de flux appliquée et testée (P1-S5)

| | |
|---|---|
| **Exigence** | P1-S5 (et P4-S1 pour le test d'isolation) |
| **Responsables** | Louki (OPNsense), chaque propriétaire de VM (pare-feu local) · **Relecteur** : Louki |
| **Référence** | [Dossier-architecture — §13. Matrice de flux](../01-Architecture/Dossier-architecture.md) et §14 |

### 10.1 OPNsense : alias et règles

1. `Firewall → Aliases` : créer tous les alias de [Dossier-architecture — §14.1 Alias OPNsense](../01-Architecture/Dossier-architecture.md).
2. `Firewall → Rules → <interface>` : créer les règles de [Dossier-architecture — §14.2 Règles par interface (évaluées de haut en bas, première correspondance)](../01-Architecture/Dossier-architecture.md), **dans l'ordre**, chacune avec la description `Fxx - …` et « Log » coché sur les règles de blocage.
3. Remplacer les règles provisoires du §3.3 (F14 `! RFC1918` → alias `FQDN_UPDATES`) et **supprimer `T-ICMP`**.
4. `Firewall → Settings → Advanced` : vérifier que les règles par défaut journalisent les paquets bloqués (« Log packets matched from the default block rules »).
5. Export : `System → Configuration → Backups → Download` (« Encrypt this configuration file » coché, mot de passe `<VAULT:opnsense/backup>`). **Ne pas** versionner ce fichier chiffré dans Git : le ranger dans le coffre. Pour le dépôt : capture + tableau Markdown des règles.

### 10.2 Pare-feu local nftables — modèle commun

`/etc/nftables.conf` sur **atl-web** :

```nft
#!/usr/sbin/nft -f
# [atl-web-{{GRPnn}}] — matrice ZALS, deuxième couche (P1-S5)
flush ruleset

define ADMIN     = 10.100.0.4
define NET_EXT   = 10.100.0.160/27
define WG_PORT   = 51822
define VMNAT_DNS = 192.168.X.2      # passerelle/DNS VMnet8 du PC de Zakaria (P0-03b)

table inet filter {
  chain input {
    type filter hook input priority 0; policy drop;
    iif "lo" accept
    ct state established,related accept
    ct state invalid drop
    iifname "wg0" ip saddr $ADMIN tcp dport 22 accept                  # F02
    iifname "wg0" ip saddr $ADMIN icmp type echo-request accept        # supervision
    iifname "wg0" ip saddr $NET_EXT tcp dport { 8443, 8080 } accept    # F12, F13 (après NAT)
    iifname "ens33" udp sport 67 udp dport 68 accept                   # bail DHCP VMware
    limit rate 10/minute log prefix "NFT-IN-DROP "                     # F99 journalisé
  }

  chain forward {
    type filter hook forward priority 0; policy drop;
  }

  chain output {
    type filter hook output priority 0; policy drop;
    oif "lo" accept
    ct state established,related accept
    oifname "wg0" accept                                   # tout ce qui part dans le tunnel est filtré par OPNsense
    # --- Verrouillage de la carte NAT : seul le transport du tunnel est permis ---
    oifname "ens33" udp dport $WG_PORT accept              # paquets WireGuard chiffrés vers le hub
    oifname "ens33" ip daddr $VMNAT_DNS udp dport 53 accept   # résolution de {{DDNS_HUB}} au démarrage du tunnel
    oifname "ens33" udp sport 68 udp dport 67 accept       # renouvellement DHCP
    limit rate 10/minute log prefix "NFT-OUT-DROP "
  }
}
```

```bash
# [atl-web-{{GRPnn}}] root — appliquer SANS se couper (console VMware ouverte)
nft -c -f /etc/nftables.conf          # vérification de syntaxe
systemctl enable --now nftables
nft -f /etc/nftables.conf
nft list ruleset
```

**Différences par VM**

| VM | `input` (lignes spécifiques) | `output` carte NAT |
|---|---|---|
| atl-db | `iifname "wg0" ip saddr $ADMIN tcp dport 22 accept` ; `iifname "wg0" ip saddr 10.100.0.66 tcp dport 5432 accept` (F11) ; bonus : `10.100.0.130` | `WG_PORT = 51822` |
| atl-cli | aucune ouverture | `WG_PORT = 51823` |
| atl-siem (pas de carte NAT, carte `ens33` sur VMnet2) | `ip saddr $ADMIN tcp dport { 22, 443 } accept` (F02, F05) ; `ip saddr { 10.100.0.32/27, 10.100.0.64/27, 10.100.0.128/27 } tcp dport { 1514, 1515 } accept` (F06, F07) ; `ip saddr 10.100.0.2 tcp dport 514 accept` (F08) | `chain output { policy accept; }` (pas de carte NAT à verrouiller) |
| atl-admin | aucune ouverture | `policy accept` |
| atl-rca / atl-ica | aucune (pas de réseau) | — |

### 10.3 Pare-feu Windows du DC

```powershell
# [atl-dc] PowerShell administrateur
Set-NetFirewallProfile -Profile Domain,Private,Public -Enabled True `
  -DefaultInboundAction Block -DefaultOutboundAction Allow `
  -LogBlocked True -LogFileName "%systemroot%\system32\LogFiles\Firewall\pfirewall.log"
# Restreindre toutes les règles entrantes actives aux seules sources autorisées (F03, F04, F10)
Get-NetFirewallRule -Direction Inbound -Enabled True |
  Set-NetFirewallRule -RemoteAddress 10.100.0.4, 10.100.0.33, 10.100.0.34, 127.0.0.1
Get-NetFirewallRule -Direction Inbound -Enabled True | Get-NetFirewallAddressFilter |
  Select-Object -First 10 RemoteAddress
```

⚠ À VÉRIFIER : après la restriction, la console AD et le DNS doivent continuer de fonctionner (`dcdiag /test:dns`). En cas de problème, restaurer les règles par défaut : `netsh advfirewall reset` (puis réappliquer).

### 10.4 Protocole de test (acceptation + rejet)

Script `tests/p1/flows.sh` exécuté depuis chaque machine source. Chaque test affiche une ligne normalisée :

```bash
#!/usr/bin/env bash
# tests/p1/flows.sh — usage : ./flows.sh <machine-source>
t() { # t <ID> <attendu OK|REFUS> <commande...>
  local id=$1 exp=$2; shift 2
  if timeout 6 "$@" >/dev/null 2>&1; then got=OK; else got=REFUS; fi
  [ "$got" = "$exp" ] && r=PASS || r=FAIL
  printf "[%s] %-48s attendu=%-5s obtenu=%-5s => %s\n" "$id" "$*" "$exp" "$got" "$r"
}
case "$1" in
  atl-admin)
    t F01 OK    curl -sk https://10.100.0.2/
    t F02 OK    nc -zw3 10.100.0.66 22
    t F03 OK    nc -zw3 10.100.0.34 3389
    t F04 OK    nc -zw3 10.100.0.34 389
    t F05 OK    nc -zw3 10.100.0.3 443 ;;
  atl-web)
    t F11  OK    nc -zw3 10.100.0.67 5432
    t F21a REFUS nc -zw3 10.100.0.3 22
    t F20  REFUS nc -zw3 10.100.0.34 389
    t F21b REFUS ping -c1 -W2 10.100.0.4
    t F24  REFUS nc -zw3 10.100.0.67 22
    t LOCK REFUS curl -s --interface ens33 https://example.org ;;   # carte NAT verrouillée
  atl-cli)
    t F12 OK    curl -s https://www.{{grpnn}}.atlaslog.local/
    t F13 OK    curl -s -o /dev/null http://www.{{grpnn}}.atlaslog.local/
    t F22a REFUS nc -zw3 10.100.0.66 8443
    t F22b REFUS nc -zw3 10.100.0.67 5432
    t F22c REFUS ping -c1 -W2 10.100.0.34
    t F22d REFUS ping -c1 -W2 10.100.0.3 ;;
  atl-db)
    t F23 REFUS nc -zw3 10.100.0.66 22 ;;
esac
```

Depuis le DC (PowerShell) — **test d'isolation P4-S1** :

```powershell
# [atl-dc] — PROD → MGMT doit être refusé
Test-Connection 10.100.0.3 -Count 2              # attendu : échec (F19)
Test-NetConnection 10.100.0.3 -Port 22           # attendu : TcpTestSucceeded False
Test-NetConnection 10.100.0.3 -Port 1514         # attendu : True (seule exception F06, après P1-C1)
```

Puis vérifier que chaque refus apparaît dans `Firewall → Log Files → Live View` (OPNsense) **et**, pour les refus locaux, dans `journalctl -k | grep NFT-` (VM).

Remplir `tests/p1/resultats-AAAAMMJJ.md` avec toutes les lignes `[Fxx] … => PASS`.

> [!example] 📸 CAPTURE `P1-S5-01` — Règles OPNsense
> **Quoi :** une capture par interface (LAN, WG_PROD, WG_DMZ, WG_EXT, WAN) montrant les règles et leurs descriptions `Fxx`.
> **Fichier :** `evidence/P1/P1-S5-01-<interface>_atl-vpn-{{GRPnn}}_AAAAMMJJ_louki.png`

> [!example] 📸 CAPTURE `P1-S5-02` — Pare-feu locaux
> **Quoi :** `nft list ruleset` sur web, db, siem, cli ; règles du pare-feu Windows (DC).
> **Fichier :** `evidence/P1/P1-S5-02_<vm>_AAAAMMJJ_<prenom>.png` (+ `.txt`)

> [!example] 📸 CAPTURE `P1-S5-03` — Journal des tests
> **Quoi :** sortie de `flows.sh` sur chaque source, toutes les lignes `PASS`.
> **Fichier :** `evidence/P1/P1-S5-03_<vm>_AAAAMMJJ_<prenom>.png`

> [!example] 📸 CAPTURE `P1-S5-04` / `P4-S1-01` — Isolation PROD → MGMT
> **Quoi :** ping refusé depuis le DC **et** la ligne de blocage correspondante dans le journal OPNsense (même horodatage).
> **Fichier :** `evidence/P4/P4-S1-01_atl-dc-{{GRPnn}}_AAAAMMJJ_soufiane.png` et `…_atl-vpn-…_louki.png`
> **Rapport :** P1-S5 et P4-S1.

> [!success] 💾 COMMIT
> **Branche :** `feat/louki/p1-s5-matrice`
> **Fichiers :** `network/opnsense/aliases.md`, `network/opnsense/rules-<interface>.md`, `systems/firewall/nftables-<vm>.conf` (×5), `systems/firewall/windows-dc.ps1`, `tests/p1/flows.sh`, `tests/p1/resultats-AAAAMMJJ.md`, preuves
> **Message :** `feat(p1-s5): matrice de flux deny-by-default appliquee (OPNsense + nftables) et testee`

---

## ✅ Checklist de sortie de P1 (J1 + J2)

- [ ] P1-S1 : `openssl verify` OK pour web et vpn ; arborescence PKI ; racine éteinte et sans carte réseau
- [ ] P1-S2 : 301, HTTPS valide, TLS 1.0/1.1 refusés, cadenas
- [ ] P1-S3 : handshake des 4 peers, ping inter-postes, flux métier cli → web, Wireshark chiffré
- [ ] P1-S4 : 6 règles chargées, 6 alertes déclenchées par des tests réels
- [ ] P1-S5 : règles OPNsense + nftables + Windows, `flows.sh` 100 % PASS, refus journalisés
- [ ] P4-S1 : ping PROD → MGMT refusé et journalisé
- [ ] Tous les commits mergés via PR relue
- [ ] `evidence/INDEX.md` à jour

Signature du relecteur : ______________ Date : ______
