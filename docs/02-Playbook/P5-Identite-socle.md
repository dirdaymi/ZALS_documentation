---
titre: P5 — Identité (socle)
jalon: J6
exigences: P5-S1, P5-S2, P5-S3, P5-S4
tags: [zals, playbook, p5, socle]
---

# P5 — Identité : Active Directory (socle)

> [!abstract] Objectif
> Les quatre paramètres de mots de passe sont effectifs, les comptes d'administration sont séparés des comptes quotidiens, NTLMv1 est désactivé par GPO, et le score PingCastle s'est amélioré entre l'audit initial et l'audit final.

> [!danger] ⛔ NE PAS COMMENCER AVANT
> P4 validé, **et** PingCastle « avant » réalisé juste après la promotion du DC (P1 §5.2).

| Étape | Responsable | Relecteur |
|---|---|---|
| Toutes | Soufiane | Anouar |

Toutes les commandes s'exécutent sur `atl-dc-{{GRPnn}}` (RDP depuis `atl-admin`, flux F03), PowerShell **administrateur**, sauf mention contraire.

---

## P5-S4a — PingCastle « avant »

> [!important] À faire juste après la promotion (P1 §5.2), avant toute autre modification.

```powershell
# [atl-dc] — télécharger PingCastle (édition gratuite) depuis https://www.pingcastle.com/download/
New-Item -ItemType Directory C:\Audit\PingCastle -Force | Out-Null
# décompresser l'archive dans C:\Audit\PingCastle, puis :
cd C:\Audit\PingCastle
.\PingCastle.exe --healthcheck --server {{grpnn}}.atlaslog.local --level Full
# génère ad_hc_{{grpnn}}.atlaslog.local.html et .xml
Rename-Item .\ad_hc_{{grpnn}}.atlaslog.local.html "PingCastle-avant-$(Get-Date -f yyyyMMdd).html"
```

> [!example] 📸 CAPTURE `P5-S4-01` — Score initial
> **Quoi :** en-tête du rapport HTML (score global et les 4 sous-scores) + liste des règles critiques.
> **Fichier :** `evidence/P5/P5-S4-01_atl-dc-{{GRPnn}}_AAAAMMJJ_soufiane.png` + rapport HTML
> **Rapport :** P5-S4, tableau avant / après.

---

## P5-S2 — Organisation, comptes et tiering

### 1. Unités d'organisation et groupes

```powershell
# [atl-dc]
$base = "DC={{grpnn}},DC=atlaslog,DC=local"
New-ADOrganizationalUnit -Name "ZALS" -Path $base -ProtectedFromAccidentalDeletion $true
$ou = "OU=ZALS,$base"
"Tier0-Admins","Tier1-Admins","Utilisateurs","Comptes-Service","Groupes" | ForEach-Object {
  New-ADOrganizationalUnit -Name $_ -Path $ou -ProtectedFromAccidentalDeletion $true }

New-ADGroup -Name "GG-T0-AdminsDomaine"  -GroupScope Global -Path "OU=Groupes,$ou" -Description "Tier 0 : administration du domaine"
New-ADGroup -Name "GG-T1-AdminsServeurs" -GroupScope Global -Path "OU=Groupes,$ou" -Description "Tier 1 : administration des serveurs"
New-ADGroup -Name "GG-Utilisateurs-ZALS" -GroupScope Global -Path "OU=Groupes,$ou"
```

### 2. Comptes quotidiens et comptes d'administration

```powershell
# [atl-dc] — comptes quotidiens (non privilégiés)
$membres = @("soufiane","louki","zakaria","anouar")      # + noms de famille réels
foreach ($p in $membres) {
  $sam = "$p.{{nom}}"
  New-ADUser -Name $sam -SamAccountName $sam -UserPrincipalName "$sam@{{grpnn}}.atlaslog.local" `
    -Path "OU=Utilisateurs,$ou" -AccountPassword (Read-Host -AsSecureString "Mot de passe $sam") `
    -Enabled $true -ChangePasswordAtLogon $true
  Add-ADGroupMember "GG-Utilisateurs-ZALS" -Members $sam
}
# comptes d'administration séparés
New-ADUser -Name "adm.soufiane.{{nom}}" -SamAccountName "adm.soufiane.{{nom}}" -Path "OU=Tier0-Admins,$ou" `
  -AccountPassword (Read-Host -AsSecureString "Mot de passe adm.soufiane") -Enabled $true   # → <VAULT:ad/adm.soufiane>
Add-ADGroupMember "GG-T0-AdminsDomaine" -Members "adm.soufiane.{{nom}}"
Add-ADGroupMember "Domain Admins"       -Members "adm.soufiane.{{nom}}"
foreach ($p in "louki","zakaria","anouar") {
  New-ADUser -Name "adm.$p.{{nom}}" -SamAccountName "adm.$p.{{nom}}" -Path "OU=Tier1-Admins,$ou" `
    -AccountPassword (Read-Host -AsSecureString "Mot de passe adm.$p") -Enabled $true
  Add-ADGroupMember "GG-T1-AdminsServeurs" -Members "adm.$p.{{nom}}"
}
# protections des comptes privilégiés
Add-ADGroupMember "Protected Users" -Members "adm.soufiane.{{nom}}"
Get-ADUser -Filter 'SamAccountName -like "adm.*"' | Set-ADAccountControl -AccountNotDelegated $true
```

### 3. Réduire « Domain Admins » au strict nécessaire

```powershell
Get-ADGroupMember "Domain Admins" | Select-Object SamAccountName
# Le compte intégré Administrator : mot de passe long et unique, marqué sensible, utilisé seulement en secours
Set-ADUser Administrator -AccountNotDelegated $true -Description "Compte de secours - ne pas utiliser"
```

Soufiane travaille ensuite **avec `adm.soufiane.{{nom}}`** pour l'administration et `soufiane.{{nom}}` pour le reste.

**Vérification**

```powershell
Get-ADGroupMember "Domain Admins","Enterprise Admins","Schema Admins" -ErrorAction SilentlyContinue |
  Select-Object @{n='Groupe';e={$_.distinguishedName.Split(',')[1]}}, SamAccountName
foreach ($p in "soufiane","louki","zakaria","anouar") {
  "{0} : {1}" -f "$p.{{nom}}", ((Get-ADPrincipalGroupMembership "$p.{{nom}}").Name -join ", ") }
```

**Critère** : `Domain Admins` = `Administrator` + `adm.soufiane.{{nom}}` ; `Schema Admins` et `Enterprise Admins` = `Administrator` seul (à vider pendant les remédiations PingCastle si recommandé) ; les comptes `prenom.nom` n'appartiennent qu'à `Domain Users` et `GG-Utilisateurs-ZALS`.

> [!example] 📸 CAPTURE `P5-S2-01` — Tiering (preuve exigée)
> **Quoi :** la sortie de la vérification + la console « Utilisateurs et ordinateurs AD » montrant les OU `Tier0-Admins`, `Tier1-Admins`, `Utilisateurs`.
> **Fichier :** `evidence/P5/P5-S2-01_atl-dc-{{GRPnn}}_AAAAMMJJ_soufiane.png`

---

## P5-S1 — Politique de mots de passe du domaine

> [!important] Où se règle la politique ?
> Les paramètres de mot de passe et de verrouillage d'un domaine se règlent dans la GPO **liée à la racine du domaine** (Default Domain Policy). Une GPO liée à une OU n'a pas d'effet sur ces paramètres pour les comptes du domaine (pour cela : FGPP, bonus).

**Étapes (console « Gestion de stratégie de groupe », `gpmc.msc`)**

1. `Forêt → Domaines → {{grpnn}}.atlaslog.local → Default Domain Policy → Modifier`.
2. `Configuration ordinateur → Stratégies → Paramètres Windows → Paramètres de sécurité → Stratégies de comptes` :

| Stratégie | Valeur | Exigence |
|---|---|---|
| Stratégie de mot de passe → Longueur minimale du mot de passe | **12** | longueur ≥ 12 |
| → Durée de vie maximale du mot de passe | **90 jours** | âge max 90 j |
| → Conserver l'historique des mots de passe | **12** | historique 12 |
| → Le mot de passe doit respecter des exigences de complexité | Activé | bonne pratique |
| Stratégie de verrouillage → Seuil de verrouillage | **5** tentatives | 5 échecs |
| → Durée de verrouillage | **15 minutes** | 15 min |
| → Réinitialiser le compteur après | **15 minutes** | |

3. Appliquer : `gpupdate /force`.

**Vérification**

```powershell
Get-ADDefaultDomainPasswordPolicy
gpresult /scope computer /h C:\Audit\gpresult-P5-S1.html
```

**Test sur un compte de test**

```powershell
New-ADUser -Name "test.gpo" -SamAccountName "test.gpo" -Path "OU=Utilisateurs,$ou" `
  -AccountPassword (ConvertTo-SecureString "MotDePasse!2026Ok" -AsPlainText -Force) -Enabled $true
# 1. Longueur : mot de passe de 10 caractères refusé
Set-ADAccountPassword "test.gpo" -Reset -NewPassword (ConvertTo-SecureString "Court!2026" -AsPlainText -Force)
#    attendu : erreur « ne répond pas aux exigences de longueur, de complexité ou d'historique »
# 2. Verrouillage : 5 mauvais mots de passe (depuis atl-admin, flux F04)
```

```bash
# [atl-admin] — 5 échecs d'authentification LDAP pour test.gpo
for i in 1 2 3 4 5; do ldapwhoami -x -H ldap://10.100.0.34 -D "test.gpo@{{grpnn}}.atlaslog.local" -w "Faux$i" ; done
```

```powershell
# [atl-dc]
Get-ADUser test.gpo -Properties LockedOut, BadLogonCount, LockoutTime | Select-Object Name, LockedOut, BadLogonCount, LockoutTime
#    attendu : LockedOut = True
Get-ADUser test.gpo -Properties PasswordLastSet, msDS-UserPasswordExpiryTimeComputed |
  Select-Object Name, PasswordLastSet, @{n='Expire';e={[datetime]::FromFileTime($_.'msDS-UserPasswordExpiryTimeComputed')}}
#    attendu : expiration = PasswordLastSet + 90 jours
Unlock-ADAccount test.gpo
```

> [!example] 📸 CAPTURE `P5-S1-01` — GPO (preuve exigée)
> **Quoi :** l'éditeur de la Default Domain Policy (les 6 valeurs) + `Get-ADDefaultDomainPasswordPolicy` + extrait du `gpresult`.
> **Fichier :** `evidence/P5/P5-S1-01_atl-dc-{{GRPnn}}_AAAAMMJJ_soufiane.png` + `gpresult-P5-S1.html`

> [!example] 📸 CAPTURE `P5-S1-02` — Test sur compte (preuve exigée)
> **Quoi :** refus du mot de passe court, compte verrouillé après 5 échecs, date d'expiration à +90 jours.
> **Fichier :** `evidence/P5/P5-S1-02_atl-dc-{{GRPnn}}_AAAAMMJJ_soufiane.png`

---

## P5-S3 — Désactivation de NTLMv1 et des protocoles faibles

1. `gpmc.msc` → clic droit sur le domaine → « Créer un objet GPO dans ce domaine, et le lier ici » → nom : `GPO-ZALS-Securite-Protocoles`. La lier **aussi** à l'OU `Domain Controllers`.
2. Modifier → `Configuration ordinateur → Stratégies → Paramètres Windows → Paramètres de sécurité → Stratégies locales → Options de sécurité` :

| Option | Valeur |
|---|---|
| Sécurité réseau : niveau d'authentification LAN Manager | **Envoyer uniquement les réponses NTLMv2. Refuser LM et NTLM** (= niveau 5) |
| Sécurité réseau : ne pas stocker de valeurs de hachage de niveau LAN Manager… | Activé |
| Client réseau Microsoft : communications signées numériquement (toujours) | Activé |
| Serveur réseau Microsoft : communications signées numériquement (toujours) | Activé |
| Contrôleur de domaine : conditions requises pour la signature de serveur LDAP | Exiger la signature |

3. Désactiver SMBv1 :

```powershell
Set-SmbServerConfiguration -EnableSMB1Protocol $false -Force
Get-WindowsOptionalFeature -Online -FeatureName SMB1Protocol | Select-Object State
```

4. `gpupdate /force` puis vérifier :

```powershell
reg query HKLM\SYSTEM\CurrentControlSet\Control\Lsa /v LmCompatibilityLevel      # attendu : 0x5
gpresult /scope computer /v | Select-String -Context 0,2 "LmCompatibilityLevel","GPO-ZALS"
```

> [!example] 📸 CAPTURE `P5-S3-01` — Paramètre GPO (preuve exigée)
> **Quoi :** l'option dans l'éditeur de GPO + `reg query` = `0x5`.
> **Fichier :** `evidence/P5/P5-S3-01_atl-dc-{{GRPnn}}_AAAAMMJJ_soufiane.png`

> [!success] 💾 COMMIT
> **Branche :** `feat/soufiane/p5-gpo-tiering` · **Fichiers :** `identity/ad/03-ou-groupes.ps1`, `identity/ad/04-comptes.ps1` (sans mot de passe), `identity/ad/gpo/` (exports `Backup-GPO -All -Path …`), `identity/ad/README.md` · **Message :** `feat(p5-s1,p5-s2,p5-s3): GPO mots de passe, tiering et NTLMv2 uniquement`

---

## P5-S4b — Remédiations PingCastle et audit « après »

1. Ouvrir le rapport « avant » : section « Risk model », traiter **d'abord toutes les règles de catégorie critique** (score élevé).
2. Remédiations fréquentes sur un domaine neuf (vérifier qu'elles figurent bien dans **votre** rapport) :

| Règle PingCastle (exemple) | Remédiation | Commande |
|---|---|---|
| Corbeille AD désactivée | activer la corbeille | `Enable-ADOptionalFeature 'Recycle Bin Feature' -Scope ForestOrConfigurationSet -Target {{grpnn}}.atlaslog.local` |
| Spooler actif sur le DC | désactiver le service d'impression | `Stop-Service Spooler; Set-Service Spooler -StartupType Disabled` |
| NTLMv1 / LM autorisés | GPO P5-S3 | — |
| Signature LDAP/SMB non exigée | GPO P5-S3 | — |
| Comptes admin non protégés | `Protected Users`, « compte sensible » | P5-S2 |
| Schema Admins non vide | retirer les membres | `Remove-ADGroupMember "Schema Admins" -Members Administrator` (à rajouter temporairement si besoin) |
| Stratégie d'audit insuffisante | audit avancé par GPO | `auditpol /set /category:"Account Logon","Account Management","Logon/Logoff","DS Access" /success:enable /failure:enable` (puis par GPO) |
| Mots de passe qui n'expirent jamais | corriger les comptes concernés (sauf services gérés) | `Get-ADUser -Filter 'PasswordNeverExpires -eq $true'` |
| LAPS absent | bonus P2-B1 (accepté comme risque résiduel en socle) | — |

3. Noter chaque remédiation dans `identity/pingcastle/remediations.md` (règle, avant, mesure, commande, effet).
4. Relancer :

```powershell
cd C:\Audit\PingCastle
.\PingCastle.exe --healthcheck --server {{grpnn}}.atlaslog.local --level Full
Rename-Item .\ad_hc_{{grpnn}}.atlaslog.local.html "PingCastle-apres-$(Get-Date -f yyyyMMdd).html"
```

**Critère** : score global **inférieur** (meilleur) à l'initial ; plus aucune règle critique non justifiée.

> [!example] 📸 CAPTURE `P5-S4-02` — Score final
> **Quoi :** en-tête du rapport final à côté du rapport initial.
> **Fichier :** `evidence/P5/P5-S4-02_atl-dc-{{GRPnn}}_AAAAMMJJ_soufiane.png` + rapport HTML

> [!success] 💾 COMMIT
> **Branche :** `test/soufiane/p5-s4-pingcastle` · **Fichiers :** `identity/pingcastle/PingCastle-avant-*.html`, `…-apres-*.html`, `identity/pingcastle/remediations.md` · **Message :** `test(p5-s4): PingCastle avant XX / apres YY et remediations`
> **Attention :** relire les rapports HTML avant de pousser : ils ne doivent contenir aucun mot de passe.

---

## ✅ Checklist de sortie de P5 (J6, partie AD)

- [ ] 4 paramètres effectifs, vérifiés sur `test.gpo` (gpresult + test)
- [ ] Tiering : Domain Admins minimal, comptes quotidiens non privilégiés
- [ ] `LmCompatibilityLevel = 5` par GPO
- [ ] PingCastle avant / après, score amélioré, remédiations listées

Signature du relecteur : ______________ Date : ______
