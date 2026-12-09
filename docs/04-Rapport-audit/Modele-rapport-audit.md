---
titre: Rapport d'audit avec remédiations et preuves — modèle
livrable: 2 / 3 (CdC §10)
groupe: ZALS ({{GRPnn}})
tags: [zals, rapport, audit, modele]
---

# Rapport d'audit avec remédiations et preuves — AtlasLog ({{GRPnn}})

> [!info] Mode d'emploi
> - Chaque section « Partie » suit la même structure : **état initial → tests → écarts → mesures → état final → preuves**.
> - Chaque figure suit la légende en 5 champs de [Conventions-captures-commits — §Règles obligatoires (CdC §6.2)](../02-Playbook/Conventions-captures-commits.md).
> - Les identifiants de captures (`P1-S3-02`, etc.) sont ceux du playbook : il suffit de les reprendre dans l'ordre.
> - Responsable de la consolidation : Anouar. Chaque partie est rédigée par son responsable et relue par un autre membre.

## 0. Synthèse

| Partie | Socle | Challenges | Bonus | Indicateur principal avant → après |
|---|---|---|---|---|
| 1 Réseau et périmètre | ☐ complet | _/2 | _/1 | flux non maîtrisés : X → 0 ; règles IDS : 0 → 6 |
| 2 Systèmes | ☐ | _/2 | _/1 | Lynis moyen : XX → YY |
| 3 Donnée | ☐ | _/2 | _/1 | données en clair au repos : oui → non |
| 4 Virtualisation | ☐ | _/1 | _/1 | — |
| 5 Identité | ☐ | _/3 | _/1 | PingCastle : XX → YY |
| 6 Cloud | ☐ | _/2 | _/1 | Prowler CRITICAL/HIGH : X/Y → 0/0 |
| Volets bonus A / B | | | _/2 | |

Risques résiduels principaux (3 à 5 lignes) : …

## 1. Méthodologie

- Périmètre audité (VM, compte cloud, dépôt) et hors périmètre.
- Outils et versions : Lynis, PingCastle, BloodHound CE, Prowler, Suricata, Wazuh, nmap, testssl.sh, Volatility 3.
- Règles d'éthique : tests limités au périmètre du groupe (CdC §14), données fictives.
- Dates des audits initiaux et finaux.

## 2. Partie 1 — Réseau et périmètre

### 2.1 État initial
Infrastructure sans segmentation ni chiffrement entre sites (situation de départ du scénario), aucun IDS, aucune PKI.

### 2.2 Tests et constats
| Test | Résultat initial | Écart |
|---|---|---|
| Joignabilité MGMT depuis PROD | (avant P1-S5) | isolation absente |
| … | | |

### 2.3 Mesures appliquées et preuves
| Exigence | Mesure | Preuve | Statut |
|---|---|---|---|
| P1-S1 PKI 2 niveaux | racine hors ligne, émettrice, certificats web/vpn | `P1-S1-01` à `-05` | ✅ |
| P1-S2 HTTPS seul | nginx TLS 1.2+, 301, NAT 443→8443 | `P1-S2-01` à `-04` | |
| P1-S3 WireGuard | 3 instances, 4 peers, Wireshark | `P1-S3-01` à `-04` | |
| P1-S4 Suricata | 6 règles, 6 alertes | `P1-S4-01` à `-07` | |
| P1-S5 Matrice | OPNsense + nftables + Windows, tests | `P1-S5-01` à `-04` | |
| P1-C1 SIEM | Wazuh, corrélation 100200 | `P1-C1-01` à `-03` | |
| P1-C2 Zero Trust | 3 politiques | dossier §27 | |
| P1-B1 | OCSP stapling, rotation WG | `P1-B1-*` | |

#### Tableau des règles Suricata
| SID | Règle | Commande de test | Alerte (horodatage) |
|---|---|---|---|
| 9100001 | Scan SYN | `nmap -sS …` | |

#### Journal des tests de flux
(insérer `tests/p1/resultats-AAAAMMJJ.md`)

### 2.4 État final et risques résiduels
- Hub = point unique de défaillance ; trafic HTTPS non inspecté par Suricata ; …

## 3. Partie 2 — Systèmes d'exploitation

### 3.1 Scores Lynis
| VM | Score avant | Score après | Nombre de remédiations | Preuves |
|---|---|---|---|---|
| atl-web | | | | `P2-S1-01/02` |
| atl-db | | | | |
| atl-siem | | | | |
| atl-admin | | | | |
| atl-cli | | | | |
| atl-rca | | | | |
| atl-ica | | | | |

### 3.2 Remédiations (extrait par VM, détail en annexe)
### 3.3 SSH, services, sudo
### 3.4 AppArmor (P2-C1), CIS (P2-C2), TOTP et Windows (P2-B1)
### 3.5 Durcissement d'OPNsense (checklist, écart E-13)

## 4. Partie 3 — Sécurité de la donnée
### 4.1 LUKS (état initial : données en clair) → `P3-S1-*`
### 4.2 bcrypt → `P3-S2-*`
### 4.3 Sauvegardes 3-2-1 et restauration → `P3-S3-*`
### 4.4 Masquage (P3-C1), exercice de perte de clé (P3-C2), sauvegarde immuable (P3-B1)

## 5. Partie 4 — Virtualisation
### 5.1 Segmentation et test d'isolation → `P4-S1-*`
### 5.2 Inventaire et versions → `P4-S2-*`
### 5.3 Politique de snapshots → `P4-S3-*`
### 5.4 Analyse Volatility 3 (P4-C1) → `P4-C1-*`
### 5.5 Chiffrement des VM et choix type 1 / type 2 (P4-B1)

## 6. Partie 5 — Identité (AD + IAM cloud)
### 6.1 PingCastle avant / après
| Indicateur | Avant | Après |
|---|---|---|
| Score global | | |
| Stale objects | | |
| Privileged accounts | | |
| Trusts | | |
| Anomalies | | |

### 6.2 GPO, tiering, NTLMv1 → `P5-S1-*`, `P5-S2-*`, `P5-S3-*`
### 6.3 Kerberoasting (P5-C1), BloodHound (P5-C2), IAM cloud (P5-C3)
### 6.4 FGPP et alerte (P5-B1)

## 7. Partie 6 — Cloud
### 7.1 Bucket, VPC, CloudTrail → `P6-S*`
### 7.2 Secrets (P6-C1)
### 7.3 Prowler
| Sévérité | Avant | Après |
|---|---|---|
| CRITICAL | | 0 |
| HIGH | | 0 |
| MEDIUM | | |

### 7.4 Budget et SCP (P6-B1)

## 8. Volets bonus A et B
### 8.1 K3s durci → `BA-*`
### 8.2 Réponse à incident → `BB-*` (chronologie, IoC, remédiations)

## 9. Restauration des sauvegardes (synthèse)
Résumé du test P3-S3 et de l'exercice P3-C2 : durée, résultat, preuves.

## 10. Risques résiduels et plan d'amélioration
| Risque | Gravité | Justification de l'acceptation | Amélioration proposée |
|---|---|---|---|

## Annexes
- A. [Checklist-nommage](../99-Annexes/Checklist-nommage.md) remplie (exigée CdC §10)
- B. [Registre-ecarts](../99-Annexes/Registre-ecarts.md) avec les validations de l'enseignant
- C. Rapports bruts : Lynis, PingCastle, BloodHound, Prowler (dossiers du dépôt)
- D. `evidence/INDEX.md`
- E. Sources citées
