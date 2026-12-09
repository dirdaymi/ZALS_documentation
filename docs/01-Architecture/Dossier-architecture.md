---
titre: Dossier d'architecture sécurisée — AtlasLog
groupe: ZALS ({{GRPnn}})
version: v1.0
date: 2026-12-04
auteurs: Soufiane {{nom}}, Louki {{nom}}, Zakaria {{nom}}, Anouar {{nom}}
livrable: 1 / 3 (CdC §10)
tags: [zals, architecture, livrable]
---

# Dossier d'architecture sécurisée — PME AtlasLog

> [!info] Export
> Ce document est rédigé pour Obsidian. Pour le rendu PDF/DOCX demandé par le CdC : `Ctrl+P` → « Export to PDF », ou Pandoc : `pandoc Dossier-architecture.md -o Dossier-architecture.docx`. Les diagrammes Mermaid sont rendus par Obsidian ; pour Pandoc, exportez-les d'abord en PNG (`docs/figures/`).

---

## 1. Présentation

| Élément | Valeur |
|---|---|
| Projet | Sécurisation de bout en bout d'une infrastructure hybride de PME |
| Organisation fictive | AtlasLog, PME de logistique (~60 collaborateurs) |
| Groupe | ZALS — identifiant officiel `{{GRPnn}}` |
| Membres | Soufiane {{nom}}, Louki {{nom}}, Zakaria {{nom}}, Anouar {{nom}} |
| Module | Sécurité des infrastructures et Cloud — Université Mundiapolis, 2026-2027 |
| Référence | Cahier des charges v1.2 |

Ce dossier décrit l'architecture cible, les choix techniques et leur justification, la segmentation, les flux autorisés, la PKI, la répartition des rôles et les risques. Il est la référence de conception ; la réalisation est décrite dans le playbook et les preuves dans le rapport d'audit.

## 2. Contexte

AtlasLog dispose d'un annuaire Active Directory, d'un serveur web métier exposé adossé à une base PostgreSQL contenant des données clients (fictives), et d'un compte cloud servant à l'archivage. L'infrastructure a été administrée sans politique de sécurité formalisée.

La direction mandate l'équipe sécurité pour : cloisonner le réseau, chiffrer les échanges entre sites, durcir les systèmes, protéger la donnée, maîtriser les identités, sécuriser le compte cloud et prouver le résultat par des audits avant / après. Seules des solutions libres ou gratuites sont autorisées.

L'infrastructure est **entièrement virtualisée sur les quatre ordinateurs personnels des membres**, situés à quatre adresses différentes. Cette contrainte reproduit une PME multisite : chaque PC est un « site » relié aux autres par un VPN.

## 3. Objectifs

| # | Objectif | Mesure |
|---|---|---|
| O1 | Cloisonner l'infrastructure en zones de confiance | MGMT injoignable depuis PROD (ping refusé et journalisé) |
| O2 | Chiffrer tous les échanges entre sites | Capture Wireshark : uniquement de l'UDP WireGuard chiffré entre PC |
| O3 | Ne publier qu'un service, en HTTPS uniquement | Un seul couple de ports publié ; TLS 1.0/1.1 refusés |
| O4 | Détecter les attaques | ≥ 5 règles Suricata déclenchées par des tests réels ; corrélation SIEM |
| O5 | Durcir les systèmes | Lynis ≥ 75 sur chaque VM Linux |
| O6 | Protéger la donnée | LUKS, bcrypt coût ≥ 12, sauvegarde 3-2-1 restaurée |
| O7 | Maîtriser les identités | GPO conformes, tiering, PingCastle amélioré |
| O8 | Sécuriser le cloud | Bucket privé, CloudTrail alertant, Prowler sans CRITICAL/HIGH |

## 4. Périmètre

**Dans le périmètre** : les VM listées en §9, le compte AWS du groupe, le dépôt GitHub privé, le coffre à secrets.

**Hors périmètre** : les PC hôtes et leur système (sauf configuration VMware), les box Internet (sauf la redirection UDP de la box du hub), le réseau de l'université. Aucun test offensif n'est mené en dehors des VM et du compte cloud du groupe (CdC §14).

## 5. Contraintes

| Contrainte | Source | Effet sur la conception |
|---|---|---|
| Plan d'adressage 10.100.0.0/24 imposé, adresses .2, .3, .34, .66, .67 | CdC §9.3 | Conservées à l'identique (§10) |
| VM jamais centralisées sur un seul PC | CdC §3.3 | Répartition sur 4 PC (§9) |
| Somme des VM d'un PC < moitié de sa RAM | CdC §7.1 | Respectée sauf PC de Louki : écart E-03 |
| Nommage avec `{{GRPnn}}` | CdC §6.1 | Partout (VM, AD, certificats, cloud) |
| Solutions libres ou gratuites | CdC §2 | OPNsense, WireGuard, Wazuh, Ubuntu, Windows Server Éval., AWS Free Plan |
| Membres à des adresses différentes | Organisation du groupe | Mode à distance (CdC §9.2) : overlay WireGuard |
| Pas de secret dans Git | CdC §9.3 | Coffre KeePassXC, `.gitignore`, gitleaks |

## 6. Architecture physique

Chaque PC exécute VMware Workstation Pro. OPNsense, le SIEM et le poste d'administration sont sur le PC de Louki (le « hub »). Les autres VM rejoignent leur zone par un tunnel WireGuard vers OPNsense, en utilisant la connexion Internet de chaque membre.

```mermaid
flowchart TB
    INET(("Internet"))
    subgraph PCL["PC Louki — 16 Go (hub)"]
        direction TB
        OPN["atl-vpn-GRPnn<br/>OPNsense<br/>WAN Bridged + VMnet2"]
        subgraph V2["VMnet2 Host-only = LAN MGMT 10.100.0.0/27"]
            SIEM["atl-siem-GRPnn<br/>10.100.0.3"]
            ADM["atl-admin-GRPnn<br/>10.100.0.4"]
        end
        OPN --- V2
    end
    subgraph PCS["PC Soufiane — 32 Go"]
        DC["atl-dc-GRPnn<br/>wg 10.100.0.34<br/>NIC NAT = transport"]
    end
    subgraph PCZ["PC Zakaria — 8 Go"]
        WEB["atl-web-GRPnn<br/>wg 10.100.0.66"]
        DB["atl-db-GRPnn<br/>wg 10.100.0.67"]
    end
    subgraph PCA["PC Anouar — 32 Go"]
        CLI["atl-cli-GRPnn<br/>wg 10.100.0.162"]
        RCA["atl-rca / atl-ica<br/>PKI hors ligne, 0 NIC"]
        K3S["atl-k3s-GRPnn (bonus)<br/>wg 10.100.0.130"]
    end
    INET <-->|"box : UDP 51821-51824"| OPN
    DC -. "wg-prod :51821" .-> INET
    WEB -. "wg-dmz :51822" .-> INET
    DB -. "wg-dmz :51822" .-> INET
    CLI -. "wg-ext :51823" .-> INET
    K3S -. "wg-app :51824" .-> INET
```

*Figure 1 — Architecture physique.* **Interprétation** : aucun PC ne porte toute l'infrastructure ; seul le hub doit être joignable depuis Internet (UDP 51821-51824). Les tunnels sont initiés par les VM, ce qui fonctionne derrière la box de chaque membre sans redirection de port chez eux.

### 6.1 Rôle des cartes réseau

| VM | Carte 1 | Carte 2 | Remarque |
|---|---|---|---|
| OPNsense | WAN : Bridged sur la carte physique de Louki (IP `{{WAN_HUB}}` réservée sur la box) | LAN : VMnet2 Host-only (10.100.0.2/27) | Repli : WAN en NAT VMware + redirection de ports VMware |
| SIEM, atl-admin | VMnet2 Host-only uniquement | — | Aucun accès direct à Internet : tout passe par OPNsense |
| DC, web, db, cli, k3s | NAT VMware (VMnet8) | — (interface `wg0` logicielle) | La carte NAT ne transporte que le tunnel chiffré |
| atl-rca, atl-ica | **aucune** | — | Transfert de fichiers par clé USB connectée à la VM |

> [!warning] Verrouillage de la carte NAT
> La carte NAT est une porte directe vers Internet. Sur chaque VM concernée, le pare-feu local n'autorise en sortie sur cette carte **que** : DHCP vers VMware, DNS vers la passerelle VMware (pour résoudre `{{DDNS_HUB}}`), et l'UDP vers le hub. Tout le reste passe par `wg0` donc par OPNsense. Sans cette règle, une VM compromise pourrait sortir sans être vue.

### 6.2 Réglages VMware communs

- VMnet2 (PC de Louki) : Host-only, sous-réseau 10.100.0.0/27, **DHCP VMware désactivé**, **« Connect a host virtual adapter » décoché** : le PC de Louki n'est pas dans la zone MGMT.
- Toutes les VM : VMware Tools / open-vm-tools à jour, dossiers partagés désactivés, glisser-déposer désactivé (sauf besoin ponctuel documenté).
- Chiffrement des VM sensibles (DC, db, rca, ica) : bonus P4-B1.

## 7. Architecture logique

```mermaid
flowchart LR
    subgraph EXT["EXT — 10.100.0.160/27 (non fiable)"]
        CLI["atl-cli .162"]
    end
    subgraph DMZ["DMZ — 10.100.0.64/27 (exposée)"]
        WEB["atl-web .66"]
        DB["atl-db .67"]
    end
    subgraph PROD["PROD — 10.100.0.32/27"]
        DC["atl-dc .34"]
    end
    subgraph MGMT["MGMT — 10.100.0.0/27 (confiance haute)"]
        SIEM["atl-siem .3"]
        ADM["atl-admin .4"]
    end
    OPN{{"OPNsense<br/>.2 / .33 / .65 / .161<br/>deny-by-default"}}
    CLI -->|"443, 80 publiés (NAT)"| OPN
    OPN -->|"8443, 8080"| WEB
    WEB -->|"5432"| OPN
    OPN -->|"5432"| DB
    ADM -->|"22, 443, 3389, AD"| OPN
    DC -->|"1514 logs"| OPN
    WEB -->|"1514 logs"| OPN
    DB -->|"1514 logs"| OPN
    OPN -->|"1514"| SIEM
    OPN -->|"syslog + Suricata"| SIEM
```

*Figure 2 — Architecture logique et flux principaux.* **Interprétation** : toute communication entre deux zones, et même entre deux VM d'une même zone (web → db), traverse OPNsense. Seuls `atl-siem` et `atl-admin`, sur le même réseau local MGMT, se parlent sans le traverser ; ce flux est filtré par le pare-feu local du SIEM.

## 8. Segmentation

| Zone | Niveau de confiance | Contenu | Ce qu'elle peut initier | Ce qui peut l'atteindre |
|---|---|---|---|---|
| **MGMT** | Haute | OPNsense (.2), SIEM (.3), atl-admin (.4) | Administration de toutes les zones depuis `atl-admin` | Rien, sauf les journaux tcp/1514 vers le SIEM |
| **PROD** | Haute | DC (.34) | DNS/NTP vers sa passerelle, journaux, mises à jour Windows | `atl-admin` (RDP, outils AD) ; OPNsense (requêtes DNS relayées) |
| **DMZ** | Faible | web (.66), db (.67) | web → db 5432 ; journaux ; mises à jour ; db → S3 (sauvegarde) | EXT sur les ports publiés uniquement ; `atl-admin` en SSH |
| **EXT** | Nulle | atl-cli (.162) | Ports publiés 443 et 80 sur 10.100.0.161 | Rien |
| **APP** (bonus) | Faible | atl-k3s (.130) | k3s → db 5432 | EXT sur un port publié dédié |

> [!note] Règle « aucune connexion de PROD vers MGMT »
> Elle est respectée pour tout le plan d'administration (ICMP, SSH, HTTPS, GUI). **Seule exception** : le flux tcp/1514 des agents Wazuh vers `10.100.0.3`, indispensable à la centralisation des journaux (challenge P1-C1). Il est unidirectionnel, limité à une adresse et un port, et journalisé. Voir question n°3 du [Registre-ecarts](../99-Annexes/Registre-ecarts.md).

## 9. Inventaire des VM

Voir [Valeurs-de-reference — §3. Inventaire des VM](Valeurs-de-reference.md) (source unique). Résumé :

| VM | Rôle | PC | Zone | Adresse |
|---|---|---|---|---|
| `atl-vpn-{{GRPnn}}` | Pare-feu, WireGuard, NAT, Suricata, DNS/NTP | Louki | toutes | .2 / .33 / .65 / .161 |
| `atl-siem-{{GRPnn}}` | Wazuh (manager, indexeur, dashboard) | Louki | MGMT | .3 |
| `atl-admin-{{GRPnn}}` | Poste d'administration (SSH, navigateur, outils d'audit) | Louki | MGMT | .4 |
| `atl-dc-{{GRPnn}}` | AD DS, DNS, Kerberos | Soufiane | PROD | .34 |
| `atl-web-{{GRPnn}}` | nginx + application Flask | Zakaria | DMZ | .66 |
| `atl-db-{{GRPnn}}` | PostgreSQL 16 sur volume LUKS | Zakaria | DMZ | .67 |
| `atl-cli-{{GRPnn}}` | Client externe : tests web, attaques, audit externe | Anouar | EXT | .162 |
| `atl-rca-{{GRPnn}}` | AC racine hors ligne | Anouar | — | aucune |
| `atl-ica-{{GRPnn}}` | AC émettrice hors ligne | Anouar | — | aucune |
| `atl-k3s-{{GRPnn}}` | Bonus A : cluster K3s | Anouar | APP | .130 |

## 10. Plan d'adressage

### 10.1 Comparaison avec le plan imposé

| Sous-réseau | Attribution CdC | Attribution ZALS | Conformité |
|---|---|---|---|
| 10.100.0.0/27 | Socle commun : vpn .2, siem .3 | MGMT : vpn .2, siem .3, admin .4 | ✅ adresses conservées |
| 10.100.0.32/27 | Membre 1 : dc .34 | PROD : passerelle .33, dc .34 | ✅ |
| 10.100.0.64/27 | Membre 2 : web .66, db .67 | DMZ : passerelle .65, web .66, db .67 | ✅ |
| 10.100.0.96/27 | Membre 3 | réservé | ✅ non utilisé |
| 10.100.0.128/27 | Membre 4 | APP (bonus K3s) : .129, .130 | ⚠ écart E-05 |
| 10.100.0.160/27 | Client de test et extensions | EXT : passerelle .161, cli .162 | ✅ |

**Vérification des chevauchements** : chaque /27 est porté par une seule interface OPNsense ; aucune adresse d'instance WireGuard n'appartient à un autre /27 ; les réseaux VMware NAT (192.168.x.0/24) et les LAN domestiques ne font pas partie de 10.100.0.0/24. Aucun chevauchement. Seul risque : un membre dont la box utiliserait 10.100.0.0/24 (improbable) — à vérifier en P0.

### 10.2 Interfaces d'OPNsense

| Interface | Périphérique | Adresse | Rôle |
|---|---|---|---|
| WAN | carte 1 (Bridged) | `{{WAN_HUB}}` (DHCP réservé), passerelle = box | Internet, arrivée des tunnels |
| LAN | carte 2 (VMnet2) | 10.100.0.2/27 | MGMT |
| WG_PROD | instance `wg-prod` | 10.100.0.33/27 | PROD |
| WG_DMZ | instance `wg-dmz` | 10.100.0.65/27 | DMZ |
| WG_EXT | instance `wg-ext` | 10.100.0.161/27 | EXT |
| WG_APP | instance `wg-app` | 10.100.0.129/27 | APP (bonus) |

### 10.3 Routes

- OPNsense : les routes vers chaque /32 de peer sont créées automatiquement à partir des `AllowedIPs` ; route par défaut via la box.
- VM peers : `wg-quick` installe une route par défaut dans le tunnel (`AllowedIPs = 0.0.0.0/0`) et conserve l'accès à l'endpoint par la carte NAT (marquage de paquets géré par `wg-quick`).
- SIEM, atl-admin : passerelle par défaut 10.100.0.2.

## 11. WireGuard

### 11.1 Topologie retenue : hub-and-spoke, une instance par zone

| Alternative | Avantages | Limites | Décision |
|---|---|---|---|
| **Une instance par zone, chaque VM est un peer** | Une zone = une interface = un onglet de règles ; anti-usurpation par clé ; VM réparties librement | Chaque VM a une carte NAT à verrouiller ; hub = point unique de défaillance | ✅ Retenue |
| Une seule instance pour tous les peers | Un seul port | Toutes les zones sur la même interface : règles moins lisibles, Suricata ne distingue plus les zones | ❌ |
| Maillage entre PC (sans hub) | Pas de point unique | Le trafic entre PC contourne OPNsense : plus de filtrage central | ❌ |
| Routeur intermédiaire par PC | VM métier sans WireGuard | Une VM de plus par PC à durcir ; rejeté par le groupe | ❌ |

### 11.2 Paramètres

| Paramètre | Valeur | Raison |
|---|---|---|
| Endpoint | `{{DDNS_HUB}}:<port>` | L'IP publique de la box peut changer : nom DDNS |
| Ports | 51821 (prod), 51822 (dmz), 51823 (ext), 51824 (app) | Une instance par zone |
| `AllowedIPs` côté OPNsense | `/32` de la VM | Une clé = une adresse (anti-usurpation) |
| `AllowedIPs` côté VM | `0.0.0.0/0` | Tout le trafic, y compris Internet, passe par OPNsense |
| `PersistentKeepalive` | 25 s | Garde le tunnel ouvert derrière la box du membre |
| MTU | 1420 (défaut) | À réduire à 1380 en cas de pertes ⚠ |
| Clés | une paire par VM, générée sur la VM | La clé privée ne quitte jamais la VM |

### 11.3 Tests de fonctionnement

| Test | Commande | Attendu |
|---|---|---|
| Handshake | `wg show` (VM) / Status WireGuard (OPNsense) | handshake < 2 min |
| Ping inter-postes | `ping 10.100.0.34` depuis `atl-web` (si autorisé temporairement) puis depuis `atl-admin` | réponses |
| Chiffrement | Wireshark sur la carte physique du PC hôte | uniquement UDP 5182x, contenu illisible |
| Sortie Internet par le hub | `curl ifconfig.me` depuis une VM | IP publique de la box de **Louki** |

## 12. OPNsense

| Fonction | Configuration |
|---|---|
| Interfaces | §10.2 |
| Filtrage | deny-by-default sur chaque interface, journalisation des refus (§14) |
| NAT sortant | automatique sur WAN pour 10.100.0.0/24 |
| NAT entrant | §15 |
| DNS | Unbound sur toutes les interfaces internes ; redirection de domaine `{{grpnn}}.atlaslog.local` → 10.100.0.34 |
| NTP | serveur NTP actif sur toutes les interfaces internes |
| IDS | Suricata en mode IDS (pas IPS) sur `WG_EXT` et `WG_DMZ` (segment exposé) |
| Journaux | syslog distant TCP vers 10.100.0.3:514 (pare-feu + Suricata) |
| Administration | GUI HTTPS sur 10.100.0.2 uniquement, certificat de la PKI interne, accès depuis 10.100.0.4 uniquement, SSH désactivé |
| Sauvegarde | export de configuration chiffré après chaque jalon, stocké hors dépôt |
| WAN | « Block private networks » **décoché** (le WAN est en adresse privée derrière la box) ; « Block bogon networks » coché |

## 13. Matrice de flux

Politique **deny-by-default**. Chaque ligne est testée en acceptation et chaque refus significatif en rejet (P1-S5). « Contrôle » indique où le flux est filtré.

| ID | Source | Destination | Proto / port | Sens | Action | Contrôle | Justification |
|---|---|---|---|---|---|---|---|
| F01 | atl-admin .4 | OPNsense .2 | tcp/443 | MGMT local | ✅ | pare-feu OPNsense (LAN) | GUI d'administration |
| F02 | atl-admin .4 | VM Linux (.3, .66, .67, .130) | tcp/22 | MGMT → toutes | ✅ | OPNsense + nftables VM | Administration SSH |
| F03 | atl-admin .4 | dc .34 | tcp/3389 | MGMT → PROD | ✅ | OPNsense + pare-feu Windows | Administration AD |
| F04 | atl-admin .4 | dc .34 | tcp/udp 53, 88, 389, 636, tcp/445 | MGMT → PROD | ✅ | OPNsense + pare-feu Windows | Audits PingCastle/BloodHound, tests Kerberos |
| F05 | atl-admin .4 | siem .3 | tcp/443 | MGMT local | ✅ | nftables siem | Dashboard Wazuh (ne traverse pas OPNsense) |
| F06 | dc, web, db, k3s | siem .3 | tcp/1514 | PROD/DMZ/APP → MGMT | ✅ | OPNsense + nftables siem | **Seule exception vers MGMT** : journaux |
| F07 | dc, web, db, k3s | siem .3 | tcp/1515 | idem | ✅ temporaire | OPNsense | Enrôlement des agents, règle désactivée ensuite |
| F08 | OPNsense .2 | siem .3 | tcp/514 | MGMT local | ✅ | nftables siem | Journaux pare-feu + Suricata |
| F09 | chaque VM | passerelle de sa zone | udp/tcp 53, udp/123 | local à la zone | ✅ | OPNsense | DNS et NTP |
| F10 | OPNsense (Unbound) | dc .34 | udp/tcp 53 | pare-feu → PROD | ✅ | pare-feu Windows | Résolution de la zone AD |
| F11 | web .66 | db .67 | tcp/5432 | DMZ → DMZ | ✅ | OPNsense (WG_DMZ) + nftables db + `pg_hba` | Application → base |
| F12 | atl-cli .162 | 10.100.0.161 | tcp/443 → .66:8443 | EXT → DMZ | ✅ NAT | OPNsense + nftables web | Publication HTTPS |
| F13 | atl-cli .162 | 10.100.0.161 | tcp/80 → .66:8080 | EXT → DMZ | ✅ NAT | OPNsense + nftables web | Redirection vers HTTPS |
| F14 | DMZ (web, db) | Internet (miroirs Ubuntu, paquets Wazuh) | tcp/80, 443 | DMZ → WAN | ✅ restreint (alias) | OPNsense | Mises à jour |
| F15 | db .67 | S3 `eu-west-3` | tcp/443 | DMZ → WAN | ✅ restreint (alias) | OPNsense | Sauvegarde hors site |
| F16 | dc .34 | Internet | tcp/80, 443 | PROD → WAN | ✅ | OPNsense | Windows Update |
| F17 | MGMT (siem, admin) | Internet | tcp/80, 443 | MGMT → WAN | ✅ | OPNsense | Mises à jour, console et CLI AWS, Prowler |
| F18 | Internet | WAN OPNsense | udp/51821-51824 | WAN → pare-feu | ✅ | OPNsense | Tunnels WireGuard |
| F19 | PROD | MGMT (hors F06/F07) | tout, dont ICMP | PROD → MGMT | ❌ + log | OPNsense | Isolation P4-S1 |
| F20 | DMZ | PROD | tout | DMZ → PROD | ❌ + log | OPNsense | Cloisonnement |
| F21 | DMZ | MGMT (hors F06/F07) | tout | DMZ → MGMT | ❌ + log | OPNsense | Cloisonnement |
| F22 | EXT | tout sauf F12/F13 | tout | EXT → * | ❌ + log | OPNsense | Zone non fiable |
| F23 | autre que web | db .67 | tcp/5432 | * → DMZ | ❌ + log | OPNsense + nftables db | Base accessible au seul web |
| F24 | autre que atl-admin | toute VM | tcp/22, 3389 | * → * | ❌ + log | OPNsense + pare-feu local | Administration réservée |
| F25 | WAN | tout le reste | tout | WAN → * | ❌ | OPNsense | Rien n'est publié sur Internet |
| F26 | k3s .130 (bonus) | db .67 | tcp/5432 | APP → DMZ | ✅ | OPNsense + nftables db | Application conteneurisée |
| F27 | atl-cli .162 | 10.100.0.161 | tcp/8444 → k3s (bonus) | EXT → APP | ✅ NAT | OPNsense | Publication K3s |
| F99 | tout | tout | tout | — | ❌ + log | OPNsense + pare-feu local | Politique par défaut |

> [!note] Flux de retour
> Les réponses aux flux autorisés sont acceptées par le suivi d'état (stateful) d'OPNsense et de nftables (`ct state established,related`). Aucune règle « retour » explicite n'est écrite.

## 14. Politique de pare-feu

### 14.1 Alias OPNsense

| Alias | Type | Contenu |
|---|---|---|
| `NET_MGMT` | réseau | 10.100.0.0/27 |
| `NET_PROD` | réseau | 10.100.0.32/27 |
| `NET_DMZ` | réseau | 10.100.0.64/27 |
| `NET_EXT` | réseau | 10.100.0.160/27 |
| `NET_APP` | réseau | 10.100.0.128/27 |
| `H_ADMIN` | hôte | 10.100.0.4 |
| `H_SIEM` | hôte | 10.100.0.3 |
| `H_DC` | hôte | 10.100.0.34 |
| `H_WEB` | hôte | 10.100.0.66 |
| `H_DB` | hôte | 10.100.0.67 |
| `P_AD` | ports | 53, 88, 389, 636, 445 |
| `FQDN_UPDATES` | hôtes (FQDN) | `archive.ubuntu.com`, `security.ubuntu.com`, `packages.wazuh.com` |
| `FQDN_S3` | hôtes (FQDN) | `s3.eu-west-3.amazonaws.com`, `atlaslog-backup-{{grpnn}}.s3.eu-west-3.amazonaws.com` |

### 14.2 Règles par interface (évaluées de haut en bas, première correspondance)

**LAN (MGMT)**

| # | Action | Source | Destination | Port | Flux |
|---|---|---|---|---|---|
| 1 | Pass | `H_ADMIN` | LAN address | 443 | F01 |
| 2 | Pass | `H_ADMIN` | `NET_DMZ`, `NET_APP`, `H_SIEM` | 22 | F02 |
| 3 | Pass | `H_ADMIN` | `H_DC` | 3389, `P_AD` | F03, F04 |
| 4 | Pass | `NET_MGMT` | LAN address | 53, 123 | F09 |
| 5 | Pass | `NET_MGMT` | ! `RFC1918` (Internet) | 80, 443 | F17 |
| 6 | Block + log | any | any | any | F99 |

**WG_PROD**

| # | Action | Source | Destination | Port | Flux |
|---|---|---|---|---|---|
| 1 | Pass | `H_DC` | `H_SIEM` | 1514 (1515 temporaire) | F06, F07 |
| 2 | Pass | `NET_PROD` | WG_PROD address | 53, 123 | F09 |
| 3 | Pass | `H_DC` | ! `RFC1918` | 80, 443 | F16 |
| 4 | Block + log | `NET_PROD` | `NET_MGMT` | any (dont ICMP) | F19 |
| 5 | Block + log | any | any | any | F99 |

**WG_DMZ**

| # | Action | Source | Destination | Port | Flux |
|---|---|---|---|---|---|
| 1 | Pass | `H_WEB` | `H_DB` | 5432 | F11 |
| 2 | Pass | `NET_DMZ` | `H_SIEM` | 1514 (1515 temporaire) | F06, F07 |
| 3 | Pass | `NET_DMZ` | WG_DMZ address | 53, 123 | F09 |
| 4 | Pass | `NET_DMZ` | `FQDN_UPDATES` | 80, 443 | F14 |
| 5 | Pass | `H_DB` | `FQDN_S3` | 443 | F15 |
| 6 | Block + log | any | any | any | F20, F21, F99 |

**WG_EXT**

| # | Action | Source | Destination | Port | Flux |
|---|---|---|---|---|---|
| 1 | Pass (règle associée au NAT) | `NET_EXT` | `H_WEB` | 8443, 8080 | F12, F13 |
| 2 | Block + log | any | any | any | F22 |

**WAN**

| # | Action | Source | Destination | Port | Flux |
|---|---|---|---|---|---|
| 1 | Pass | any | WAN address | udp 51821-51824 | F18 |
| 2 | Block (défaut) | any | any | any | F25 |

### 14.3 Pare-feu locaux (deuxième couche, exigée par P1-S5)

| VM | Outil | Entrant autorisé | Sortant autorisé sur la carte NAT |
|---|---|---|---|
| siem | nftables | 22 et 443 depuis .4 ; 1514/1515 depuis `NET_PROD`, `NET_DMZ`, `NET_APP` ; 514 depuis .2 | — (pas de carte NAT) |
| admin | nftables | rien (poste client) | — |
| web | nftables | 22 depuis .4 ; 8443 et 8080 depuis `NET_EXT` 10.100.0.160/27 (le port forward ne change que la destination : le web voit la vraie source .162) | DHCP, DNS VMware, UDP 51822 vers le hub |
| db | nftables | 22 depuis .4 ; 5432 depuis .66 (et .130 en bonus) | idem |
| cli | nftables | rien | DHCP, DNS VMware, UDP 51823 |
| dc | Pare-feu Windows | 3389, `P_AD` depuis .4 ; 53 depuis la passerelle .33 | option « bloquer le trafic hors tunnel » de WireGuard pour Windows |

## 15. NAT et publication web

| Couche | Configuration | Effet |
|---|---|---|
| Application | Gunicorn sur `127.0.0.1:5000` | Injoignable depuis le réseau |
| nginx | `listen 8443 ssl` (TLS 1.2 et 1.3) ; `listen 8080` → `return 301 https://$host$request_uri` | HTTPS seul ; ports réels non standard |
| OPNsense | Port forward sur `WG_EXT` : `10.100.0.161:443 → 10.100.0.66:8443` et `10.100.0.161:80 → 10.100.0.66:8080` | L'extérieur voit 443/80, jamais 8443/8080 |
| DNS « public » simulé | `/etc/hosts` de `atl-cli` : `10.100.0.161 www.{{grpnn}}.atlaslog.local` | Le nom correspond au SAN du certificat |
| Certificat | SAN : `atl-web-{{GRPnn}}.{{grpnn}}.atlaslog.local`, `www.{{grpnn}}.atlaslog.local` | Cadenas sans avertissement |

> [!warning] Port forwarding ≠ WireGuard
> WireGuard **transporte** les paquets de `atl-cli` jusqu'à OPNsense (couche transport chiffrée). Le port forwarding **traduit** ensuite l'adresse et le port de destination (10.100.0.161:443 → 10.100.0.66:8443). Ce sont deux mécanismes indépendants.

> [!note] Honnêteté sur le changement de port
> Masquer le port réel est une mesure d'**obscurité**, pas une protection. Les vraies protections sont : l'application liée à localhost, un seul service publié, TLS ≥ 1.2, le filtrage OPNsense, Suricata et AppArmor.

**Pourquoi un « Internet simulé » (EXT) et pas le vrai Internet ?** Le jour de la soutenance, les IP publiques et le réseau de l'université changent. Publier via `WG_EXT` fonctionne partout et n'expose rien sur Internet. La seule ouverture réelle sur la box est UDP 51821-51824.

## 16. PKI

### 16.1 Comparaison des options

| Critère | AC racine sur VM dédiée hors ligne | AC racine sur OPNsense |
|---|---|---|
| « Hors ligne » (exigé P1-S1) | ✅ VM sans carte réseau, éteinte | ❌ OPNsense est allumé en permanence et exposé au WAN |
| Séparation des rôles | ✅ | ❌ tout sur le pare-feu |
| Compromission du pare-feu | n'atteint pas la racine | compromet toute la confiance |
| Démonstration | « on allume, on signe, on éteint » | faible |
| Coût | 2 × 512 Mo, rarement allumées | 0 |

**Décision** : AC racine **et** AC émettrice sur deux VM dédiées **sans carte réseau** (`atl-rca`, `atl-ica`) sur le PC d'Anouar. OPNsense utilise un certificat émis par l'AC émettrice pour son interface, sans détenir aucune clé d'AC.

### 16.2 Hiérarchie et profils

| Élément | CN | Clé | Durée | Extensions clés |
|---|---|---|---|---|
| AC racine | `AtlasLog Root CA {{GRPnn}}` | RSA 4096, chiffrée AES-256 | 10 ans | `CA:TRUE`, `keyCertSign, cRLSign` |
| AC émettrice | `AtlasLog Issuing CA {{GRPnn}}` | RSA 4096, chiffrée | 5 ans | `CA:TRUE, pathlen:0` |
| Serveur web | `atl-web-{{GRPnn}}.{{grpnn}}.atlaslog.local` | RSA 2048 | 397 jours | `serverAuth`, SAN DNS + `www` |
| GUI OPNsense (« VPN ») | `atl-vpn-{{GRPnn}}.{{grpnn}}.atlaslog.local` | RSA 2048 | 397 jours | `serverAuth`, SAN DNS + IP 10.100.0.2 |
| Dashboard Wazuh (challenge) | `atl-siem-{{GRPnn}}.{{grpnn}}.atlaslog.local` | RSA 2048 | 397 jours | `serverAuth` |

Tous les DN : `O=Université Mundiapolis, OU=3ALI-SEC-2627`.

### 16.3 Cycle de vie

1. **Cérémonie racine** (une fois) : génération sur `atl-rca`, auto-signature, export du certificat public, sauvegarde chiffrée de la clé sur clé USB.
2. **AC émettrice** : CSR générée sur `atl-ica`, transportée par clé USB vers `atl-rca`, signée, rapportée.
3. **Certificat serveur** : la CSR est générée **sur la VM serveur** (la clé privée ne bouge jamais), poussée dans le dépôt (`pki/csr/`, c'est un fichier public), copiée sur clé USB, signée sur `atl-ica`, rapportée dans le dépôt (`pki/issued/`).
4. **Distribution de la confiance** : le certificat racine est installé sur toutes les VM et les navigateurs (`update-ca-certificates`, magasin Windows « Autorités racines »).
5. **Révocation** : `openssl ca -revoke` sur `atl-ica`, génération de la CRL, publication dans le dépôt et sur le serveur web ; test par `openssl verify -crl_check`.
6. **Renouvellement** : 30 jours avant expiration, nouvelle CSR, même procédure.

### 16.4 Conservation et sauvegarde des clés

| Clé | Stockage principal | Sauvegarde | Accès |
|---|---|---|---|
| Racine | `atl-rca` (disque VM, fichier chiffré) | clé USB chiffrée conservée par Anouar + copie scellée conservée par Louki | Anouar + 1 témoin |
| Émettrice | `atl-ica` | clé USB chiffrée | Anouar |
| Serveurs | chaque VM, `chmod 600` | aucune (on réémet) | propriétaire de la VM |

## 17. Active Directory

| Élément | Valeur |
|---|---|
| Domaine | `{{grpnn}}.atlaslog.local`, NetBIOS `{{GRPnn}}` |
| Niveau fonctionnel | Windows Server 2016 (maximum disponible sur 2022) |
| DNS | intégré à AD ; redirecteur → 10.100.0.33 (OPNsense) |
| NTP | DC synchronisé sur 10.100.0.33 (dérive < 5 min pour Kerberos) |
| OU | `OU=ZALS` → `Tier0-Admins`, `Tier1-Admins`, `Utilisateurs`, `Comptes-Service`, `Groupes`, `Serveurs` |
| Comptes | `prenom.nom` (quotidiens, non privilégiés) ; `adm.prenom.nom` (administrateurs, membres de groupes dédiés) |
| Domain Admins | uniquement `Administrator` (désactivé après création des comptes admin, ou renommé) + `adm.soufiane.{{nom}}` |
| GPO mots de passe (socle) | longueur 12, verrouillage 5 échecs / 15 min, âge max 90 j, historique 12 |
| GPO NTLM (socle) | `LmCompatibilityLevel = 5` |
| Audits | PingCastle avant/après (socle) ; BloodHound avant/après et Kerberoasting (challenges) |

## 18. SIEM

### 18.1 Comparaison

| Solution | RAM | Corrélation | Agents Windows/Linux | Interface | Conformité CIS | Décision |
|---|---|---|---|---|---|---|
| **Wazuh 4.x tout-en-un** | 4 Go (8 recommandés) | Règles avec fréquence et même IP source | Oui | Dashboard | Module SCA | ✅ Retenu |
| rsyslog + SEC | < 1 Go | Par script SEC | Syslog seulement (NXLog pour Windows) | Aucune | Non | Repli |
| Graylog | ≥ 4 Go (+ OpenSearch) | Oui | Via collecteurs | Oui | Non | ❌ trop lourd |
| ELK mono-nœud | ≥ 4 Go | Oui | Via Beats | Oui | Non | ❌ trop lourd |

### 18.2 Collecte

| Source | Mécanisme | Port |
|---|---|---|
| dc, web, db, admin (et k3s) | agent Wazuh | tcp/1514 |
| OPNsense (pare-feu, Suricata) | syslog distant | tcp/514 |
| atl-cli | **aucune** (zone externe, joue l'attaquant) | — |

La centralisation et la corrélation sont un **challenge** (P1-C1). Le SIEM est installé dès les socles pour servir de témoin, mais aucune exigence socle n'en dépend.

## 19. Web et PostgreSQL

| Élément | Choix |
|---|---|
| Application | Flask + Gunicorn, données clients fictives (Faker, préfixe `TEST-`) |
| Mots de passe applicatifs | bcrypt, coût 12 (socle P3-S2) |
| Masquage | carte et identifiant national affichés partiellement (challenge P3-C1) |
| nginx | TLS 1.2/1.3, suites modernes, HSTS, en-têtes de sécurité, `server_tokens off` |
| AppArmor | profil en mode enforce pour nginx et Gunicorn (challenge P2-C1) |
| PostgreSQL 16 | `listen_addresses = '10.100.0.67'`, `scram-sha-256`, `pg_hba` limité à 10.100.0.66/32, TLS côté serveur |
| Données | volume LUKS2 de 10 Go monté sur `/var/lib/postgresql` |
| Sauvegardes | `pg_dump` chiffré par restic : copie 1 = base, copie 2 = disque VMDK sur un support physique distinct (clé/disque USB de Zakaria), copie 3 = S3 `atlaslog-backup-{{grpnn}}` |

**Risque accepté** : web et db sont dans la même zone. Une compromission du web donne accès réseau à la base sur le port 5432. Mesures : `pg_hba` et nftables limités au web, compte `svc-web` sans privilège DDL, LUKS, journaux PostgreSQL envoyés au SIEM, flux visible par Suricata sur `WG_DMZ`.

## 20. Cloud (AWS)

| Domaine | Mesure | Exigence |
|---|---|---|
| Compte | Root avec MFA, aucune clé d'accès root, root non utilisé au quotidien | P5-C3 |
| Identités | Utilisateurs nominatifs avec MFA obligatoire, droits uniquement par rôles (`role-admin`, `role-audit`, `role-backup`) | P5-C3 |
| Stockage | Buckets privés, Block Public Access, chiffrement SSE-S3, versioning, politique refusant HTTP et les principaux externes | P6-S1 |
| Réseau | VPC 10.60.0.0/16, sous-réseaux public et privé, Security Groups sans 0.0.0.0/0 sur 22/3389 | P6-S2 |
| Journalisation | CloudTrail multi-régions (événements de gestion), règle EventBridge + SNS e-mail | P6-S3 |
| Secrets | AWS Secrets Manager ou SSM Parameter Store pour le mot de passe `svc-web` | P6-C1 |
| Audit | Prowler avant/après, objectif 0 CRITICAL/HIGH | P6-C2 |
| Coût | Free Plan (6 mois ou crédits épuisés), budget avec alerte, aucune NAT Gateway, extinction en fin de projet | P6-B1 |

## 21. K3s (bonus A)

Le CdC accepte une « distribution légère locale ». `atl-k3s-{{GRPnn}}` (nœud unique) exécute l'application dans un conteneur, publiée via `WG_EXT:8444`. Mesures : NetworkPolicies deny-by-default, ServiceAccount sans droits, Pod Security Admission `restricted`, secrets Kubernetes chiffrés au repos, image non-root. **Démarré seulement après validation de tous les socles et challenges.**

## 22. Dimensionnement

Voir [Valeurs-de-reference — §4. Budget mémoire par PC (CdC §7.1)](Valeurs-de-reference.md).

| Ressource critique | Risque | Possibilité d'augmentation |
|---|---|---|
| RAM du SIEM (4 Go) | Indexeur Wazuh lent ou arrêté | Passer à 6 Go si Louki libère `atl-admin` ; limiter le heap de l'indexeur à 1 Go |
| RAM d'OPNsense (3 Go) | Suricata gourmand | 4 Go si nécessaire (écart E-03 aggravé : à valider) |
| Disque du SIEM (50 Go) | Rétention des alertes | Rétention limitée à 30 jours |
| Bande passante du hub | Tout le trafic passe par la box de Louki | Faible volume attendu (projet de démonstration) |

## 23. Choix techniques justifiés

| Domaine | Choix | Alternative écartée | Justification |
|---|---|---|---|
| Hyperviseur | VMware Workstation Pro (gratuit, type 2) | VirtualBox ; ESXi (type 1) | Imposé par le groupe ; snapshots, chiffrement de VM, fichiers `.vmem` exploitables par Volatility. Un type 1 exigerait une machine dédiée |
| Pare-feu | OPNsense | Debian + nftables | Pare-feu, WireGuard, Suricata, NAT, DNS, NTP et journaux dans un seul outil auditable (validé) |
| VPN | WireGuard | OpenVPN, Tailscale | Recommandé par le CdC ; simple, moderne, une clé = une adresse |
| IDS | Suricata (plugin OPNsense) | Snort | Exigé par le CdC ; voit tout le trafic inter-zones |
| SIEM | Wazuh | rsyslog + SEC | Agents Windows et Linux, corrélation, SCA (CIS) |
| Linux | Ubuntu Server 24.04 LTS | Debian 13 | Benchmarks CIS et SCA Wazuh disponibles, AppArmor actif par défaut |
| Windows | Windows Server 2022 Éval. | Samba 4 | Le PC de Soufiane (32 Go) l'accueille sans difficulté ; périmètre AD complet |
| PKI | OpenSSL | Easy-RSA | Contrôle complet du DN imposé et des extensions |
| Application | Flask + Gunicorn | Node, Java | Légère (1 Go de RAM), bcrypt natif |
| Base | PostgreSQL 16 | — | Imposée |
| Sauvegarde | restic | rsync | Chiffrement, versioning, dédoublonnage, mode ajout seul possible (bonus) |
| Cloud | AWS | Azure | CloudTrail cité par le CdC, Prowler très complet sur AWS |

## 24. Répartition des rôles

| Domaine | Soufiane | Louki | Zakaria | Anouar |
|---|---|---|---|---|
| OPNsense, WireGuard, NAT, Suricata, matrice | C | **R** | C | C |
| SIEM et corrélation | C | **R** | C | C |
| PKI | I | C (relecteur) | C | **R** |
| Web, nginx, TLS, AppArmor | I | C | **R** | C |
| PostgreSQL, LUKS, bcrypt, sauvegardes, masquage | I | C | **R** | C (S3) |
| AD, GPO, tiering, PingCastle, BloodHound, Kerberoasting | **R** | C | I | C |
| Cloud AWS, IAM, Prowler, secrets | C | I | C | **R** |
| Virtualisation : inventaire, snapshots | **R** (politique) | C | C | C |
| Tests externes (atl-cli), Volatility, K3s | C | C | C | **R** |
| Durcissement Linux de ses propres VM | — | **R** (siem, admin) | **R** (web, db) | **R** (cli, rca, ica, k3s) |
| Dossier d'architecture | C | **R** (réseau) | C | C |
| Rapport d'audit (consolidation) | C | C | C | **R** |

R = réalise, C = consulté, I = informé. Chaque livrable est relu par un autre membre avant d'être intégré (CdC §5.2). Détail : [Taches-par-membre](../03-Equipe-et-depot/Taches-par-membre.md).

## 25. Risques et mesures de sécurité

| Risque | Probabilité | Impact | Mesure |
|---|---|---|---|
| Hub injoignable (CGNAT, box) | Moyenne | Bloque tout | Test UDP dès P0 ; DDNS ; repli : réseau local commun ou Tailscale sous WireGuard |
| PC de Louki éteint | Élevée | Personne ne travaille | Planning de séances ; export régulier de la config OPNsense |
| VM sortant par sa carte NAT | Moyenne | Contournement du pare-feu | Verrouillage local de la carte NAT (§6.1) + vérification `curl ifconfig.me` |
| Compromission du web → base | Moyenne | Fuite de données | §19 |
| Suricata ne capture pas sur les interfaces WireGuard | Moyenne | P1-S4 en danger | Test en P1 ; repli : Suricata sur `atl-web` (RAM portée à 2 Go) |
| Fuite de secret dans Git | Moyenne | Grave | `.gitignore`, gitleaks en pre-commit, revue de PR |
| Restauration d'un snapshot du DC | Faible | Corruption AD (USN rollback) | Interdit par la politique de snapshots (§26) |
| Dépassement du budget AWS | Faible | Coût | Alerte budgétaire, aucune ressource payante |
| Preuves non conformes | Élevée | Perte de points | [Conventions-captures-commits](../02-Playbook/Conventions-captures-commits.md), revue avant chaque jalon |

## 26. Politique de snapshots (P4-S3)

| Règle | Contenu |
|---|---|
| Pourquoi c'est sensible | Un snapshot contient le disque **et** souvent la mémoire de la VM : clés privées, mots de passe en mémoire, clé LUKS déverrouillée, tickets Kerberos. Le voler revient à voler la machine |
| Qui peut créer / restaurer | Le responsable de la VM uniquement ; restauration annoncée au groupe dans le journal de bord |
| Nommage | `AAAAMMJJ-<jalon>-<motif>` (ex. `20261215-J1-avant-wireguard`) |
| Rétention | 2 snapshots maximum par VM : le dernier jalon validé et l'état « avant modification risquée ». Suppression dès que l'étape suivante est validée |
| Mémoire | Snapshots **sans mémoire** sauf besoin forensique explicite (Volatility) |
| DC | **Aucune restauration** de snapshot sur le DC (risque d'USN rollback) ; en cas de problème, réparation ou réinstallation |
| PKI | Snapshots de `atl-rca`/`atl-ica` chiffrés, conservés sur le PC d'Anouar uniquement |
| Stockage | Jamais copiés dans le dépôt, sur un drive partagé ou une clé non chiffrée |

## 27. Politiques Zero Trust (challenge P1-C2)

| # | Qui | Quoi | Depuis où | Quel appareil | Quel état |
|---|---|---|---|---|---|
| ZT-1 Administration des serveurs | Membre du groupe `zals-admins`, compte nominatif | SSH sur les VM Linux | `atl-admin` (10.100.0.4) uniquement | `atl-admin`, agent Wazuh actif, mises à jour < 7 jours | Clé SSH + TOTP (bonus) ; session journalisée ; refus sinon |
| ZT-2 Application vers base | Compte `svc-web` | Lecture/écriture des tables métier de `atlasapp`, aucun DDL | 10.100.0.66 via `wg-dmz` (clé WireGuard du web) | `atl-web`, AppArmor en enforce | TLS PostgreSQL + `scram-sha-256` ; connexions journalisées |
| ZT-3 Accès aux archives cloud | Rôle `role-backup` (restic) ; humains via `role-admin` | `s3:PutObject`, `s3:GetObject` sur `atlaslog-backup-{{grpnn}}` | Internet, via TLS uniquement (`aws:SecureTransport`) | db pour `svc-backup` ; poste avec MFA pour les humains | MFA obligatoire pour les humains ; tout accès tracé par CloudTrail |

## Annexes

- [Valeurs-de-reference](Valeurs-de-reference.md) — correspondance rôles CdC ↔ noms ZALS, inventaire daté
- [Registre-ecarts](../99-Annexes/Registre-ecarts.md) — écarts et validations de l'enseignant
- [Checklist-nommage](../99-Annexes/Checklist-nommage.md)
- Sources : documentation officielle OPNsense (docs.opnsense.org), WireGuard (wireguard.com), Wazuh (documentation.wazuh.com), Suricata (docs.suricata.io), CIS Benchmarks Ubuntu 24.04, Microsoft Learn (AD DS), AWS (docs.aws.amazon.com), Prowler (docs.prowler.com), Volatility 3 (volatility3.readthedocs.io).
