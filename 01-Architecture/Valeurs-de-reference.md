---
titre: Valeurs de référence (source unique)
tags: [zals, reference, adressage]
---

# Valeurs de référence — source unique

> [!important] Règle
> Toute adresse, tout nom, tout port utilisé dans le playbook vient d'ici. Si vous devez changer une valeur, changez-la **ici d'abord**, puis cherchez-la dans le coffre (recherche Obsidian `Ctrl+Shift+F`) et mettez à jour les pages concernées dans le **même commit**.

## 1. Variables du groupe

| Variable | Valeur | Remarque |
|---|---|---|
| `{{GRPnn}}` | à recevoir de l'enseignant (ex. `GRP03`) | obligatoire pour toute notation (CdC §6.1) |
| `{{nn}}` | numéro seul (ex. `03`) | |
| `{{grpnn}}` | minuscules (ex. `grp03`) | pour le DNS et le cloud |
| Nom d'équipe | `ZALS` | utilisé dans les documents, **jamais** à la place de `{{GRPnn}}` |
| Domaine AD | `{{grpnn}}.atlaslog.local` | NetBIOS : `{{GRPnn}}` |
| DN des certificats | `O=Université Mundiapolis, OU=3ALI-SEC-2627, CN=<fqdn>` | valeur littérale du CdC §6.1 |
| `{{DDNS_HUB}}` | nom DDNS de la box de Louki (ex. `zals-hub.duckdns.org`) | à créer en P0 |
| `{{WAN_HUB}}` | IP locale réservée pour le WAN d'OPNsense sur la box de Louki (ex. `192.168.1.250`) | réservation DHCP sur la box |
| `{{nom}}` | noms de famille des membres | comptes `prenom.nom` |

## 2. Zones et sous-réseaux (plan imposé 10.100.0.0/24)

| Sous-réseau | Zone | Interface OPNsense | Adresse OPNsense (passerelle, DNS, NTP) | Transport |
|---|---|---|---|---|
| 10.100.0.0/27 | **MGMT** | `LAN` | 10.100.0.2 | VMnet2 Host-only sur le PC de Louki |
| 10.100.0.32/27 | **PROD** | `WG_PROD` (instance `wg-prod`) | 10.100.0.33 | WireGuard |
| 10.100.0.64/27 | **DMZ** | `WG_DMZ` (instance `wg-dmz`) | 10.100.0.65 | WireGuard |
| 10.100.0.96/27 | réservé (« membre 3 » du CdC) | — | — | non utilisé |
| 10.100.0.128/27 | **APP** (bonus K3s) | `WG_APP` (instance `wg-app`) | 10.100.0.129 | WireGuard |
| 10.100.0.160/27 | **EXT** (Internet simulé) | `WG_EXT` (instance `wg-ext`) | 10.100.0.161 | WireGuard |
| 10.100.0.192/27 | libre | — | — | — |
| 10.100.0.224/27 | libre | — | — | — |

> [!note] Pourquoi /27 sur la VM et /32 dans OPNsense
> Sur la VM, l'adresse s'écrit en `/27` : la VM se voit dans le réseau de sa zone. Dans OPNsense, chaque peer est déclaré en `/32` (« cette clé = cette adresse et aucune autre ») : c'est l'anti-usurpation. Les deux sont vrais en même temps.

## 3. Inventaire des VM

| VM (= hostname) | Rôle CdC | OS | vCPU | RAM | Disque | PC hôte | Zone | Adresse | Accès réseau |
|---|---|---|---|---|---|---|---|---|---|
| `atl-vpn-{{GRPnn}}` | atl-vpn01 (remplacé par OPNsense) | OPNsense 26.x ⚠ | 2 | 3 Go | 40 Go | Louki | toutes | .2 / .33 / .65 / .161 (/.129) | WAN Bridged + VMnet2 |
| `atl-siem-{{GRPnn}}` | atl-siem01 | Ubuntu Server 24.04 LTS | 2 (4 si possible) | 4 Go | 50 Go | Louki | MGMT | 10.100.0.3 | VMnet2 uniquement |
| `atl-admin-{{GRPnn}}` | ajout (poste d'administration) | Ubuntu 24.04 + Xfce | 2 | 2 Go | 25 Go | Louki | MGMT | 10.100.0.4 | VMnet2 uniquement |
| `atl-dc-{{GRPnn}}` | atl-dc01 | Windows Server 2022 Éval. | 2 | 4 Go | 40 Go | Soufiane | PROD | 10.100.0.34 | NAT + WireGuard |
| `atl-web-{{GRPnn}}` | atl-web01 | Ubuntu Server 24.04 LTS | 1 | 1 Go | 15 Go | Zakaria | DMZ | 10.100.0.66 | NAT + WireGuard |
| `atl-db-{{GRPnn}}` | atl-db01 | Ubuntu Server 24.04 LTS | 1 | 1 Go | 20 Go + 10 Go (LUKS) | Zakaria | DMZ | 10.100.0.67 | NAT + WireGuard |
| `atl-cli-{{GRPnn}}` | atl-cli01 (client de test) | Ubuntu 24.04 + outils de test | 1 | 2 Go | 20 Go | Anouar | EXT | 10.100.0.162 | NAT + WireGuard |
| `atl-rca-{{GRPnn}}` | ajout (AC racine) | Ubuntu Server 24.04 minimal | 1 | 512 Mo | 8 Go | Anouar | aucune | **aucune carte réseau** | — |
| `atl-ica-{{GRPnn}}` | ajout (AC émettrice) | Ubuntu Server 24.04 minimal | 1 | 512 Mo | 8 Go | Anouar | aucune | **aucune carte réseau** | — |
| `atl-k3s-{{GRPnn}}` | bonus A | Ubuntu Server 24.04 + K3s | 2 | 3 Go | 25 Go | Anouar | APP | 10.100.0.130 | NAT + WireGuard |

## 4. Budget mémoire par PC (CdC §7.1)

| PC | RAM physique | Limite | VM actives | Total | Conformité |
|---|---|---|---|---|---|
| Louki | 16 Go | < 8 Go | vpn 3 + siem 4 + admin 2 | **9 Go** | ❌ **Écart E-03** déclaré à l'enseignant |
| Soufiane | 32 Go | < 16 Go | dc 4 | 4 Go | ✅ |
| Zakaria | 8 Go | < 4 Go | web 1 + db 1 | 2 Go | ✅ |
| Anouar | 32 Go | < 16 Go | cli 2 (+ rca/ica 0,5 ponctuellement, + k3s 3 en bonus) | 2 à 6 Go | ✅ |

> [!tip] Mesure d'atténuation pour l'écart E-03
> `atl-admin` n'est allumée que pendant les séances d'administration. VM éteinte = 7 Go actifs, donc conforme hors séances. À indiquer dans le registre des écarts.

## 5. WireGuard

| Instance OPNsense | Port UDP | Adresse de l'instance | Peers (`AllowedIPs` côté OPNsense) |
|---|---|---|---|
| `wg-prod` | 51821 | 10.100.0.33/27 | `atl-dc` → 10.100.0.34/32 |
| `wg-dmz` | 51822 | 10.100.0.65/27 | `atl-web` → 10.100.0.66/32 ; `atl-db` → 10.100.0.67/32 |
| `wg-ext` | 51823 | 10.100.0.161/27 | `atl-cli` → 10.100.0.162/32 |
| `wg-app` (bonus) | 51824 | 10.100.0.129/27 | `atl-k3s` → 10.100.0.130/32 |

- Endpoint pour tous les peers : `{{DDNS_HUB}}:<port de l'instance>`.
- Box de Louki : redirection **UDP 51821-51824** vers `{{WAN_HUB}}`.
- Côté VM : `Address = <ip>/27`, `AllowedIPs = 0.0.0.0/0` (tout passe par OPNsense), `PersistentKeepalive = 25`.

## 6. Ports et services

| Service | VM | Port réel (interne) | Port publié | Remarque |
|---|---|---|---|---|
| Application (Flask/Gunicorn) | web | `127.0.0.1:5000` | — | jamais exposée |
| nginx HTTPS | web | 8443/tcp | **443** sur 10.100.0.161 (NAT `wg-ext`) | « vrai port » non exposé |
| nginx HTTP (redirection seule) | web | 8080/tcp | **80** sur 10.100.0.161 | renvoie 301 vers https |
| PostgreSQL | db | 5432/tcp | — | uniquement depuis 10.100.0.66 |
| SSH | toutes les VM Linux | 22/tcp | — | uniquement depuis 10.100.0.4 (`atl-admin`) |
| RDP | dc | 3389/tcp | — | uniquement depuis 10.100.0.4 |
| GUI OPNsense | vpn | 443/tcp sur 10.100.0.2 | — | uniquement depuis 10.100.0.4 |
| Wazuh agent (événements) | siem | 1514/tcp | — | depuis toutes les VM |
| Wazuh agent (enrôlement) | siem | 1515/tcp | — | ouvert pendant l'enrôlement seulement |
| Wazuh dashboard | siem | 443/tcp | — | depuis 10.100.0.4 |
| DNS | OPNsense (Unbound) | 53 | — | chaque VM interroge la passerelle de sa zone |
| NTP | OPNsense | 123/udp | — | chaque VM interroge la passerelle de sa zone |
| AD (DNS, Kerberos, LDAP) | dc | 53, 88, 389, 636, 445… | — | depuis OPNsense (Unbound) et `atl-admin` |

## 7. Noms DNS internes (zone AD `{{grpnn}}.atlaslog.local`)

| Nom | Adresse |
|---|---|
| `atl-vpn-{{GRPnn}}` | 10.100.0.2 |
| `atl-siem-{{GRPnn}}` | 10.100.0.3 |
| `atl-admin-{{GRPnn}}` | 10.100.0.4 |
| `atl-dc-{{GRPnn}}` | 10.100.0.34 |
| `atl-web-{{GRPnn}}` | 10.100.0.66 |
| `atl-db-{{GRPnn}}` | 10.100.0.67 |
| `www` (vue externe) | 10.100.0.161 — défini dans `/etc/hosts` de `atl-cli` uniquement (simule le DNS public) |

## 8. Comptes

| Compte | Où | Usage |
|---|---|---|
| `soufiane.{{nom}}`, `louki.{{nom}}`, `zakaria.{{nom}}`, `anouar.{{nom}}` | toutes les VM Linux + AD | comptes quotidiens nominatifs |
| groupe `zals-admins` | VM Linux | seul groupe autorisé à `sudo` et en SSH |
| `adm.<prenom>.{{nom}}` | AD | comptes d'administration séparés (tiering T0/T1) |
| `svc-web` | PostgreSQL | utilisateur applicatif, moindre privilège |
| `svc-backup` | db (Linux) + IAM AWS | sauvegardes restic |
| `svc-sql` | AD | compte de service volontairement faible pour le Kerberoasting (challenge), puis remédié |

## 9. Cloud AWS

| Élément | Valeur |
|---|---|
| Région | `eu-west-3` (Paris) |
| Bucket documents | `atlaslog-docs-{{grpnn}}` |
| Bucket sauvegardes | `atlaslog-backup-{{grpnn}}` |
| Bucket CloudTrail | `atlaslog-trail-{{grpnn}}` |
| VPC | `vpc-atlaslog-{{grpnn}}`, 10.60.0.0/16 |
| Sous-réseau public | `snet-public-{{grpnn}}`, 10.60.1.0/24 |
| Sous-réseau privé | `snet-private-{{grpnn}}`, 10.60.11.0/24 |
| Trail | `trail-atlaslog-{{grpnn}}` |
| Rôles IAM | `role-admin-{{grpnn}}`, `role-audit-{{grpnn}}`, `role-backup-{{grpnn}}` |
