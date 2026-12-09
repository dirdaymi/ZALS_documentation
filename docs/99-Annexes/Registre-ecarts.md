---
titre: Registre des écarts au cahier des charges et questions à l'enseignant
tags: [zals, ecarts, validation]
---

# Registre des écarts et questions à l'enseignant

> [!important] À envoyer à l'enseignant au jalon J0
> Le CdC §8 autorise d'autres choix techniques **à condition de les valider avec l'enseignant**. Chaque ligne ci-dessous doit recevoir un statut (Validé / Refusé / À revoir) avec la date. Le registre final est annexé au dossier d'architecture.

## 1. Écarts

| ID | Exigence du CdC | Écart | Justification | Statut |
|---|---|---|---|---|
| E-01 | §3.2 : `atl-vpn01` sous Debian/Ubuntu | Remplacé par **OPNsense** | Pare-feu, WireGuard, Suricata, NAT et journaux unifiés, interface auditable | ✅ Validé (date : ____) |
| E-02 | §3.2 : `atl-vpn01` 1 vCPU / 1 Go / 15 Go | OPNsense **2 vCPU / 3 Go / 40 Go** | La documentation OPNsense exige au moins 3 Go de RAM en machine virtuelle | ☐ |
| E-03 | §7.1 : somme des VM d'un PC < moitié de sa RAM | PC de Louki : **9 Go** de VM pour 16 Go (limite 8 Go) | OPNsense (3 Go, minimum documenté) + Wazuh (4 Go) + `atl-admin` (2 Go) doivent être sur le même réseau local MGMT. Atténuation : `atl-admin` éteinte hors séances d'administration (7 Go actifs) | ☐ |
| E-04 | §3.2 : `atl-siem01` 2 vCPU / 2 Go / 25 Go | **2–4 vCPU / 4 Go / 50 Go** | Wazuh (indexeur + manager + dashboard) ne fonctionne pas avec 2 Go | ☐ |
| E-05 | §9.3 : /27 attribué par poste de membre | /27 attribué par **zone de sécurité** (MGMT, PROD, DMZ, EXT, APP) | Le CdC précise que le plan s'applique « indépendamment du poste hôte » ; les adresses imposées (.2, .3, .34, .66, .67) sont conservées | ☐ |
| E-06 | §4.4 P4-S1 : réseaux virtuels distincts sur l'hyperviseur | Zones réalisées par **une instance WireGuard = une interface OPNsense** par zone (+ VMnet2 Host-only pour MGMT) | Les VM sont réparties sur 4 PC (mode à distance §9.2) : un VMnet n'existe que sur un PC | ☐ |
| E-07 | §3.2 : liste des VM | VM ajoutées : `atl-admin` (poste d'administration MGMT), `atl-rca` et `atl-ica` (PKI hors ligne), `atl-cli` (client de test, prévu comme optionnel) | Séparation des rôles d'administration, AC racine réellement hors ligne | ☐ |
| E-08 | §4.1 P1-S1 : « certificats… pour le VPN » | WireGuard n'utilise pas de certificats X.509. Le certificat « VPN » est celui de l'**interface d'administration d'OPNsense** (`atl-vpn-{{GRPnn}}`) | Seule lecture techniquement possible avec WireGuard | ☐ |
| E-09 | §4.1 P1-S5 : matrice appliquée par pare-feu local | Appliquée **deux fois** : OPNsense (central) **et** nftables/ufw sur chaque VM Linux + pare-feu Windows sur le DC | Conforme à la lettre, renforcé par le filtrage central | ☐ (information) |
| E-10 | Décision du groupe : web → DB en L2 direct | Le flux web → DB **passe par OPNsense** (`wg-dmz`) | Chaque VM est un peer WireGuard : pas de L2 entre VM. Le flux est filtré, journalisé et visible par Suricata | ☐ (information) |
| E-11 | §8 : Debian ou Ubuntu | **Ubuntu Server 24.04 LTS** pour toutes les VM Linux | Benchmarks CIS et politiques SCA de Wazuh disponibles, AppArmor actif par défaut | ☐ (information) |
| E-12 | §8 : VMware Workstation **Player** | VMware Workstation **Pro** (gratuit pour usage personnel, Player abandonné par l'éditeur en 2024) | Seul produit VMware disponible | ☐ (information) |
| E-13 | Lynis ≥ 75 « sur chaque VM Linux » | OPNsense (FreeBSD) hors Lynis : checklist de durcissement dédiée | Lynis est conçu pour Linux ; OPNsense n'est pas une VM Linux | ☐ |
| E-14 | §8 : VMware Workstation Pro | KVM/QEMU avec virt-manager sur le PC Fedora d'Anouar | Hyperviseur déjà installé et fonctionnel ; [décision et équivalences](../decisions/2026-12-09-kvm-anouar.md) | ✅ Accord de l'enseignant confirmé par Anouar ; date et preuve à compléter |

## 2. Questions à l'enseignant (par ordre de priorité)

1. Quel est notre identifiant `GRPnn` ?
2. Validez-vous les écarts E-02 à E-08 et E-13 ?
3. P4-S1 : l'isolation MGMT / PROD est-elle acceptée si le flux de journaux **tcp/1514 vers le SIEM uniquement** est autorisé de PROD vers MGMT (tout le reste, dont le ping, étant refusé et journalisé) ?
4. La redirection 80 → 443 est-elle validée si elle est constatée sur l'adresse publiée (ports internes 8080 / 8443) ?
5. Le score Lynis ≥ 75 s'applique-t-il aussi aux VM d'infrastructure (`atl-admin`, `atl-cli`, `atl-rca`, `atl-ica`) ?
6. Un dump mémoire est-il fourni pour Volatility 3, ou devons-nous le générer ?
7. Dates exactes des jalons, de la soutenance et du dépôt de l'archive `atlas-groupe-<nn>`.
8. Le réseau de l'université laisse-t-il sortir l'UDP 51821-51824 (WireGuard) le jour de la soutenance ?
9. Faut-il donner un accès au dépôt GitHub privé (quel compte) ?
