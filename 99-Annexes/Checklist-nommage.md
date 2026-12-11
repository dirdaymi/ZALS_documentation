---
titre: Checklist de nommage (annexe exigée par le CdC §10)
tags: [zals, nommage, annexe]
---

# Checklist de nommage

> [!important] Règle d'originalité (CdC §6.1)
> Toute réalisation sans l'identifiant `{{GRPnn}}` n'est **pas notée**. Cette checklist est remplie au jalon J7 et annexée au rapport d'audit. Chaque ligne renvoie à une capture.

| Élément | Nom retenu | Règle CdC | Preuve (capture) | ✔ |
|---|---|---|---|---|
| VM OPNsense | `atl-vpn-{{GRPnn}}` | préfixe rôle + identifiant | `evidence/P0/P0-03-01_*` (inventaire VMware) | ☐ |
| VM SIEM | `atl-siem-{{GRPnn}}` | idem | idem | ☐ |
| VM administration | `atl-admin-{{GRPnn}}` | idem | idem | ☐ |
| VM DC | `atl-dc-{{GRPnn}}` | idem | idem | ☐ |
| VM web | `atl-web-{{GRPnn}}` | idem | idem | ☐ |
| VM base | `atl-db-{{GRPnn}}` | idem | idem | ☐ |
| VM client de test | `atl-cli-{{GRPnn}}` | idem | idem | ☐ |
| VM AC racine | `atl-rca-{{GRPnn}}` | idem | idem | ☐ |
| VM AC émettrice | `atl-ica-{{GRPnn}}` | idem | idem | ☐ |
| VM K3s (bonus) | `atl-k3s-{{GRPnn}}` | idem | idem | ☐ |
| Hostnames | identiques aux noms de VM | visibles dans tout terminal | `hostnamectl` sur chaque VM (`P0-05-*`) | ☐ |
| Domaine AD | `{{grpnn}}.atlaslog.local` | contient l'identifiant | `P5-S1-*` | ☐ |
| AC racine | `CN=AtlasLog Root CA {{GRPnn}}` | identifiant dans l'AC | `P1-S1-*` | ☐ |
| AC émettrice | `CN=AtlasLog Issuing CA {{GRPnn}}` | idem | `P1-S1-*` | ☐ |
| Certificat web | `CN=atl-web-{{GRPnn}}.{{grpnn}}.atlaslog.local, O=Université Mundiapolis, OU=3ALI-SEC-2627` | DN imposé | `P1-S1-*`, `P1-S2-*` | ☐ |
| Certificat VPN (GUI OPNsense) | `CN=atl-vpn-{{GRPnn}}.{{grpnn}}.atlaslog.local`, même O et OU | DN imposé | `P1-S1-*` | ☐ |
| Comptes Linux | `prenom.nom` ×4, groupe `zals-admins` | pas de compte générique | `getent passwd` (`P2-S4-*`) | ☐ |
| Comptes AD quotidiens | `prenom.nom` ×4 | idem | `P5-S2-*` | ☐ |
| Comptes AD admin | `adm.prenom.nom` | tiering | `P5-S2-*` | ☐ |
| Comptes de service | `svc-web`, `svc-backup`, `svc-sql` | préfixe `svc-` | `P3-*`, `P5-C1-*` | ☐ |
| Bucket documents | `atlaslog-docs-{{grpnn}}` | contient l'identifiant | `P6-S1-*` | ☐ |
| Bucket sauvegardes | `atlaslog-backup-{{grpnn}}` | idem | `P3-S3-*` | ☐ |
| Bucket CloudTrail | `atlaslog-trail-{{grpnn}}` | idem | `P6-S3-*` | ☐ |
| VPC et sous-réseaux | `vpc-atlaslog-{{grpnn}}`, `snet-*-{{grpnn}}` | idem | `P6-S2-*` | ☐ |
| Rôles IAM | `role-*-{{grpnn}}` | idem | `P5-C3-*` | ☐ |
| Archive de dépôt | `atlas-groupe-{{nn}}` | CdC §10 | dépôt final | ☐ |
