---
titre: Tâches par membre (backlog)
tags: [zals, taches, backlog]
---

# Tâches par membre

> [!info] Comment utiliser ce backlog
> - Chaque ligne devient une **issue GitHub** (modèle `tache.md`, voir [Depot-GitHub — §6. Modèles GitHub](Depot-GitHub.md)) avec le même ID.
> - Une tâche n'est « terminée » que si son **critère d'acceptation** est vérifié **par le relecteur** et sa **preuve** est dans `evidence/`.
> - Niveaux : **S** = socle, **C** = challenge, **B** = bonus. Ordre strict : S → C → B.
> - Estimation en heures, à corriger dans le journal de bord avec le temps réellement passé.

## Vue d'ensemble des dépendances (chemin critique)

```mermaid
flowchart LR
    P0[P0 : inventaire, VMware, VM, dépôt] --> LO1[LO-01 OPNsense]
    LO1 --> LO2[LO-02 WireGuard]
    LO2 --> PEERS[Peers : SO-01, ZA-01, AN-04]
    PEERS --> SO2[SO-02 promotion AD]
    PEERS --> AN1[AN-01 PKI]
    AN1 --> ZA2[ZA-02 nginx TLS]
    ZA2 --> LO3[LO-03 NAT + atl-cli]
    LO3 --> LO4[LO-04 Suricata]
    LO3 --> LO5[LO-05 matrice de flux]
    LO5 --> P2[P2 durcissement : tous]
    P2 --> ZA3[ZA-03 LUKS + PostgreSQL + app]
    AN5[AN-05 bucket backup] --> ZA6[ZA-06 3-2-1]
    ZA3 --> ZA6
    P2 --> SO3[SO-03..06 AD]
    AN3[AN-03 compte AWS] --> AN5
    ZA6 --> CH[Challenges]
    SO3 --> CH
    CH --> BO[Bonus]
```

**Tâches parallélisables** : pendant que Louki monte OPNsense et WireGuard (J1), Anouar prépare le compte AWS (AN-03) et la PKI hors ligne (AN-01 cérémonie racine), Soufiane installe Windows Server, Zakaria installe ses VM et écrit l'application. Le compte AWS (P6) est indépendant du réseau et peut avancer dès J0.

---

## Louki — Réseau, OPNsense, SIEM

| ID | Tâche | Exig. | Niv. | Phase | Dépend de | Critère d'acceptation | Preuve | Relecteur | h |
|---|---|---|---|---|---|---|---|---|---|
| LO-00 | Inventaire PC, VMware, VMnet2 | P4-S2, P4-S1 | S | P0 | — | VMnet2 sans adaptateur hôte ni DHCP | P0-01, P0-02, P0-03 | Anouar | 2 |
| LO-01 | Installer OPNsense, WAN/LAN, GUI sur LAN seulement | E-01 | S | P1 §1-2 | LO-00 | GUI `https://10.100.0.2` depuis atl-admin seulement ; firmware à jour | P1-01-01 | Anouar | 4 |
| LO-01b | Box : CGNAT vérifié, DDNS, réservation, redirection UDP | P1-S3 | S | P0-06, P1 §2 | LO-01 | `nslookup {{DDNS_HUB}}` = IP publique ; règle F18 | P0-06-01, P1-02-01 | Zakaria | 2 |
| LO-01c | Installer atl-siem et atl-admin (VMnet2) | — | S | P0-07b | LO-01 | ping 10.100.0.2 depuis les deux | P0-07-02 | Zakaria | 3 |
| LO-02 | 3 instances WireGuard, interfaces, règles provisoires, peers | P1-S3 | S | P1 §3-4 | LO-01b | handshake des 4 peers ; ping inter-postes ; Wireshark chiffré | P1-S3-01..04 | Anouar | 6 |
| LO-02b | NTP et Unbound (redirection de la zone AD) | P1-S3 | S | P1 §5 | LO-02, SO-02 | `resolvectl query atl-dc…` OK depuis web | P1-05-01 | Zakaria | 2 |
| LO-03 | NAT de publication 443→8443, 80→8080 sur WG_EXT | A10 | S | P1 §8 | ZA-02, AN-04 | tests P1-S2 PASS depuis atl-cli | P1-08-01, P1-S2-* | Zakaria | 2 |
| LO-04 | Suricata IDS WG_EXT/WG_DMZ + 6 règles | P1-S4 | S | P1 §9 | LO-03 | 6 alertes déclenchées par des tests réels | P1-S4-01..07 | Soufiane | 8 |
| LO-05 | Alias + règles par interface (matrice) + export | P1-S5 | S | P1 §10 | LO-03 | `flows.sh` 100 % PASS ; refus journalisés | P1-S5-01, P1-S5-03 | Anouar | 6 |
| LO-06 | Pare-feu local siem et admin | P1-S5 | S | P1 §10.2 | LO-05 | `nft list ruleset` conforme | P1-S5-02 | Zakaria | 1 |
| LO-07 | Test d'isolation PROD → MGMT | P4-S1 | S | P4 | LO-05 | ping refusé + log | P4-S1-01 | Soufiane | 1 |
| LO-08 | Lynis avant/après, SSH, services, sudo : siem et admin | P2-S1..S4 | S | P2 | LO-06 | Lynis ≥ 75 sur les 2 VM | P2-* | Zakaria | 6 |
| LO-09 | Checklist de durcissement OPNsense | E-13 | S | P2 | LO-05 | 7 contrôles cochés | capture | Anouar | 1 |
| LO-10 | Wazuh, agents, syslog OPNsense, corrélation 100200 | P1-C1 | C | C1 | P2 validé | alerte 100200 déclenchée | P1-C1-01..03 | Zakaria | 8 |
| LO-11 | Bonus : rotation clés WireGuard | P1-B1 | B | B4 | challenges validés | journal de rotation daté | P1-B1-02 | Zakaria | 2 |
| LO-12 | Bonus : TOTP SSH sur toutes les VM Linux | P2-B1 | B | B3 | idem | connexion exige le code | P2-B1-01 | Zakaria | 3 |
| LO-13 | Bonus : règle Wazuh 100300 (compte privilégié) | P5-B1 | B | B2 | LO-10 | alerte déclenchée | P5-B1-02 | Soufiane | 1 |
| LO-14 | Rédaction : chapitres réseau du dossier et du rapport | — | S | J7 | — | relu par un autre membre | — | Anouar | 4 |

## Soufiane — Identité (AD) et virtualisation (politique)

| ID | Tâche | Exig. | Niv. | Phase | Dépend de | Critère d'acceptation | Preuve | Relecteur | h |
|---|---|---|---|---|---|---|---|---|---|
| SO-00 | Inventaire PC, VMware | P4-S2 | S | P0 | — | — | P0-01, P0-02 | Anouar | 1 |
| SO-01 | Installer Windows Server 2022, rôles, WireGuard (kill-switch) | P1-S3 | S | P0-07d, P1 §4.2 | LO-02 | handshake ; `ping 10.100.0.33` | P1-S3-01 (dc) | Louki | 4 |
| SO-02 | Promotion AD, DNS, NTP, enregistrements, écoute DNS sur .34 seulement | — | S | P1 §5.2 | SO-01 | `nslookup` ne renvoie que .34 ; `w32tm` OK | P1-05-01 | Zakaria | 3 |
| SO-02b | **PingCastle « avant » juste après la promotion** | P5-S4 | S | P5-S4a | SO-02 | rapport initial | P5-S4-01 | Anouar | 1 |
| SO-03 | Pare-feu Windows restreint | P1-S5 | S | P1 §10.3 | LO-05 | `dcdiag /test:dns` OK ; refus journalisés | P1-S5-02 | Louki | 2 |
| SO-04 | OU, groupes, comptes, tiering | P5-S2 | S | P5 | P4 validé | Domain Admins minimal | P5-S2-01 | Anouar | 3 |
| SO-05 | GPO mots de passe + test sur compte | P5-S1 | S | P5 | SO-04 | 4 paramètres effectifs sur test.gpo | P5-S1-01, -02 | Anouar | 3 |
| SO-06 | GPO NTLMv2 seul, signatures SMB/LDAP, SMBv1 off | P5-S3 | S | P5 | SO-04 | `LmCompatibilityLevel = 5` | P5-S3-01 | Anouar | 2 |
| SO-07 | Remédiations PingCastle + audit « après » | P5-S4 | S | P5 | SO-05, SO-06 | score amélioré | P5-S4-02 | Anouar | 4 |
| SO-08 | Politique de snapshots + registre | P4-S3 | S | P4 | — | politique écrite, appliquée sur les 4 PC | P4-S3-01 | Louki | 2 |
| SO-09 | Kerberoasting (compte faible, remédiation) | P5-C1 | C | C7 | P5 validé | attaque réussit puis échoue | P5-C1-01, -02 | Anouar | 4 |
| SO-10 | BloodHound avant / après | P5-C2 | C | C8 | P5 validé | plus de chemin vers DA | P5-C2-01, -02 | Louki | 5 |
| SO-11 | Dump mémoire du DC pour Volatility | P4-C1 | C | C12 | autres challenges | `.vmem` + empreinte transmis | chaîne de garde | Anouar | 1 |
| SO-12 | Bonus : FGPP admins | P5-B1 | B | B2 | challenges | FGPP résultante | P5-B1-01 | Louki | 1 |
| SO-13 | Bonus : durcissement Windows (LAPS, UAC…) | P2-B1 | B | B3 | idem | mesures listées et prouvées | P2-B1-02, -03 | Zakaria | 3 |
| SO-14 | Rédaction : chapitres identité et virtualisation | — | S | J7 | — | relu | — | Anouar | 4 |

## Zakaria — Web, base de données, données

| ID | Tâche | Exig. | Niv. | Phase | Dépend de | Critère d'acceptation | Preuve | Relecteur | h |
|---|---|---|---|---|---|---|---|---|---|
| ZA-00 | Inventaire PC (8 Go), VMware | P4-S2 | S | P0 | — | — | P0-01 | Anouar | 1 |
| ZA-01 | VM web et db (+ 2e disque db), peers wg-dmz | P1-S3 | S | P0, P1 §4 | LO-02 | handshake ; `curl ifconfig.me` = box de Louki | P1-S3-01 (web, db) | Louki | 4 |
| ZA-02 | nginx TLS 1.2+, 8443/8080, application minimale | P1-S2 | S | P1 §7 | AN-02 | tests P1-S2 PASS | P1-S2-01..04 | Anouar | 4 |
| ZA-02b | Pare-feu local web et db (+ verrouillage carte NAT) | P1-S5 | S | P1 §10.2 | LO-05 | test `LOCK` = REFUS | P1-S5-02 | Louki | 2 |
| ZA-03 | Lynis, SSH, services, sudo : web et db | P2-S1..S4 | S | P2 | P1 validé | Lynis ≥ 75 | P2-* | Anouar | 8 |
| ZA-04 | LUKS2 sur db, clé de secours, en-tête sauvegardé | P3-S1 | S | P3 | ZA-03 | `luksDump` 2 slots ; volume illisible fermé | P3-S1-01..03 | Louki | 3 |
| ZA-05 | PostgreSQL TLS, `pg_hba`, schéma, application bcrypt | P3-S2 | S | P3 | ZA-04, AN-02 (cert db) | 0 hachage non conforme | P3-S2-01, -02 | Soufiane | 6 |
| ZA-06 | Sauvegarde 3-2-1 restic + restauration complète | P3-S3 | S | P3 | ZA-05, AN-05 | même md5 après restauration S3 | P3-S3-01..03 | Anouar | 6 |
| ZA-07 | AppArmor nginx en enforce | P2-C1 | C | C3 | P3 validé | DENIED journalisé | P2-C1-01, -02 | Louki | 3 |
| ZA-08 | Tableau CIS (pilotage, collecte auprès de chacun) | P2-C2 | C | C4 | LO-10 (SCA) | ≥ 20 contrôles par VM | P2-C2-01 | Anouar | 5 |
| ZA-09 | Masquage avant / après | P3-C1 | C | C5 | ZA-05 | champs partiels | P3-C1-01, -02 | Soufiane | 1 |
| ZA-10 | Exercice de perte de clé LUKS | P3-C2 | C | C6 | ZA-04 | reprise par clé de secours | P3-C2-01..03 | Louki | 2 |
| ZA-11 | Secrets de l'application via `systemd-creds` | P6-C1 | C | C10 | ZA-05 | `env` sans mot de passe, application fonctionnelle | P6-C1-01 | Louki | 2 |
| ZA-12 | Bonus : dépôt restic immuable (Object Lock) | P3-B1 | B | B5 | AN-xx bucket | suppression refusée | P3-B1-01 | Louki | 2 |
| ZA-13 | Bonus : image Docker de l'application | Bonus A | B | B7 | challenges | image non-root | — | Anouar | 2 |
| ZA-14 | Rédaction : chapitres systèmes et données | — | S | J7 | — | relu | — | Soufiane | 4 |

## Anouar — PKI, tests, Cloud, K3s, Volatility, consolidation

| ID | Tâche | Exig. | Niv. | Phase | Dépend de | Critère d'acceptation | Preuve | Relecteur | h |
|---|---|---|---|---|---|---|---|---|---|
| AN-00 | Inventaire PC, VMware, coffre KeePassXC, dépôt GitHub | P4-S2 | S | P0 | — | dépôt + gitleaks + coffre opérationnels | P0-04-01 | Louki | 5 |
| AN-01 | VM PKI sans carte réseau, cérémonie racine, AC émettrice | P1-S1 | S | P0-07c, P1 §6.2-6.3 | — | `openssl verify` racine → émettrice OK | P0-07-01, P1-S1-01, -02 | Louki | 4 |
| AN-02 | Certificats web, vpn, db ; distribution de la confiance ; révocation testée | P1-S1 | S | P1 §6.4-6.6 | AN-01 | `openssl verify` OK ; `certificate revoked` | P1-S1-03..05 | Louki | 4 |
| AN-03 | Compte AWS sécurisé (root MFA, utilisateur nominatif, budget) | P6 | S | P6-00 | — | root sans clé ; MFA | P6-00-01 | Soufiane | 2 |
| AN-04 | atl-cli : outils, peer wg-ext, `/etc/hosts`, pare-feu local | P1-S2 | S | P0, P1 §8.2 | LO-02 | tests P1-S2 lancés | P1-S2-* | Zakaria | 3 |
| AN-05 | **Bucket de sauvegarde + `svc-backup` (dès J4)** | P6-S1 | S | P6-S1b | AN-03 | clé transmise par le coffre | — | Zakaria | 1 |
| AN-06 | Bucket documents : BPA, chiffrement, versioning, politique, tests | P6-S1 | S | P6-S1a | AN-03 | accès anonyme refusé | P6-S1-01, -02 | Zakaria | 2 |
| AN-07 | VPC public/privé, SG, SG par défaut vide | P6-S2 | S | P6-S2 | AN-03 | aucun 0.0.0.0/0 sur 22/3389 | P6-S2-01, -02 | Louki | 3 |
| AN-08 | CloudTrail + alerte EventBridge/SNS testée | P6-S3 | S | P6-S3 | AN-03 | e-mail reçu | P6-S3-01, -02 | Louki | 3 |
| AN-09 | Lynis, services, sudo : cli, rca, ica (SSH : cli) | P2-S1..S4 | S | P2 | P1 validé | Lynis ≥ 75 | P2-* | Louki | 6 |
| AN-10 | Inventaire consolidé des VM et versions | P4-S2 | S | P4 | tous | aucune VM fantôme | P4-S2-01 | Zakaria | 2 |
| AN-11 | Politiques Zero Trust reliées aux preuves | P1-C2 | C | C2 | P1 validé | 3 politiques × 5 dimensions | dossier §27 | Louki | 2 |
| AN-12 | Attaque Kerberoasting depuis atl-admin | P5-C1 | C | C7 | SO-09 | hashcat retrouve puis échoue | P5-C1-01, -02 | Soufiane | 2 |
| AN-13 | IAM moindre privilège, MFA partout, gitleaks historique | P5-C3 | C | C9 | AN-03 | `mfa_active` partout ; no leaks | P5-C3-01, -02 | Soufiane | 3 |
| AN-14 | Paramètres sensibles dans SSM Parameter Store | P6-C1 | C | C10 | AN-13 | récupération démontrée | P6-C1-02 | Zakaria | 1 |
| AN-15 | Prowler avant / remédiations / après | P6-C2 | C | C11 | AN-13, AN-14 | 0 CRITICAL / 0 HIGH | P6-C2-01, -02 | Zakaria | 6 |
| AN-16 | **Volatility 3 (en dernier des challenges)** | P4-C1 | C | C12 | SO-11 | processus + artefact interprétés | P4-C1-01..03 | Soufiane | 5 |
| AN-17 | Bonus : budget testé + SCP | P6-B1 | B | B1 | challenges | alerte + refus | P6-B1-* | Soufiane | 2 |
| AN-18 | Bonus : OCSP stapling (réponse pré-signée) | P1-B1 | B | B4 | idem | `Cert Status: good` | P1-B1-01 | Zakaria | 2 |
| AN-19 | Bonus : chiffrement des VM sensibles + type 1/2 | P4-B1 | B | B6 | AN-16 | VM chiffrées | P4-B1-01 | Louki | 2 |
| AN-20 | Bonus A : K3s durci | Bonus A | B | B7 | idem | app publiée, NetworkPolicy prouvée | BA-* | Louki | 12 |
| AN-21 | **Bonus B : réponse à incident (en dernier)** | Bonus B | B | B8 | AN-16 | rapport complet | BB-* | Zakaria | 8 |
| AN-22 | Consolidation du rapport d'audit, checklist de nommage, archive | CdC §10 | S | J7 | tous | archive `atlas-groupe-{{nn}}` déposée | — | tous | 8 |

## Tâches communes à tous

| ID | Tâche | Quand | Critère |
|---|---|---|---|
| ALL-01 | Journal de bord (`docs/journal-de-bord.md`) : une entrée par séance | chaque séance | date, auteur, décisions, incidents, temps |
| ALL-02 | Revue croisée de chaque PR | à chaque PR | approbation du relecteur désigné |
| ALL-03 | Mise à jour de `evidence/INDEX.md` | à chaque preuve | exigence → fichier → auteur → date |
| ALL-04 | Point de synchronisation hebdomadaire (30 min) | chaque semaine | avancement, blocages, prochaines tâches |
| ALL-05 | Préparation de la soutenance : chacun sait expliquer toute l'infrastructure | J7 | répétition générale + vidéos de secours des démonstrations |

## Jalons, synchronisations et validations croisées

| Jalon | Point de synchronisation | Validation croisée |
|---|---|---|
| J0 | réunion de lancement, envoi du registre des écarts | chaque checklist P0 signée par un autre membre |
| J1 | démonstration interne : tunnels + HTTPS | Anouar relit LO-02, Louki relit AN-01/02 |
| J2 | démonstration interne : Suricata + matrice | Soufiane relit LO-04, tous exécutent `flows.sh` |
| J3 | revue des scores Lynis | relecteurs par VM (tableau P2) |
| J4 | restauration en direct devant le groupe | Anouar relit ZA-06 |
| J5 | revue du chapitre virtualisation | Louki relit SO-08 |
| J6 | PingCastle et cloud | Anouar relit SO-07, Soufiane relit AN-03..08 |
| J7 | répétition de la soutenance, dépôt | relecture complète du dossier et du rapport par 2 membres |
