---
titre: Conventions — captures, commits, format des étapes
tags: [zals, playbook, conventions]
---

# Conventions du playbook

À lire **avant** la première étape. Toutes les pages du playbook suivent ces règles.

## 1. Format d'une étape

Chaque étape a la même structure :

| Rubrique | Contenu |
|---|---|
| **ID** | `P<partie>-<S/C/B><n>` = exigence du CdC (ex. `P1-S3` = partie 1, socle n°3) |
| **Responsable / Relecteur** | qui fait, qui relit avant le merge |
| **Où** | PC, VM et utilisateur sur lesquels les commandes s'exécutent |
| **Prérequis** | étapes qui doivent être terminées avant |
| **Objectif** | ce qui doit être vrai à la fin |
| **Commandes** | blocs à copier tels quels. La première ligne en commentaire indique la machine : `# [atl-web] en tant que zakaria.{{nom}}` |
| **Explication** | ce que fait chaque paramètre important |
| **Vérification** | commande + résultat attendu |
| 📸 **Capture** | ce qu'il faut capturer pour le rapport |
| 💾 **Commit** | ce qu'il faut versionner dans le dépôt |
| **Dépannage** | erreurs fréquentes |
| **Retour arrière** | comment annuler l'étape |

## 2. Les captures 📸

Chaque capture est annoncée par un encadré :

> [!example] 📸 CAPTURE `P1-S3-02` — titre
> **Quoi :** ce qui doit être visible.
> **Fichier :** `evidence/P1/P1-S3-02_atl-dc-{{GRPnn}}_AAAAMMJJ_auteur.png`
> **Rapport :** section du rapport d'audit où elle sera insérée.

### Règles obligatoires (CdC §6.2)

1. **Le hostname doit être visible** dans chaque capture de terminal. Les invites sont configurées en P0 pour l'afficher en clair (`zakaria.{{nom}}@atl-web-{{GRPnn}}:~$`).
2. **Lisible sans zoom** : police du terminal ≥ 14 pt, capture limitée à la fenêtre utile.
3. **Pas de secret visible** : masquer mots de passe, clés privées, codes TOTP, clés AWS. Un secret visible = capture refaite.
4. **Nommage** : `<ID>-<n°>_<vm>_<AAAAMMJJ>_<prenom>.png`, rangée dans `evidence/P<partie>/`.
5. **Légende en 5 champs** dans `evidence/INDEX.md` et dans le rapport :

```markdown
**Figure P1-S3-02 — Handshake WireGuard entre atl-dc et OPNsense**
- Contexte : VM atl-dc-GRP03 (PC Soufiane), tunnel wg-prod.
- Commande : `wg show` (PowerShell administrateur).
- Résultat attendu : « latest handshake » de moins de 2 minutes, compteurs « transfer » non nuls.
- Résultat obtenu : handshake il y a 14 s, 18,3 KiB reçus / 22,1 KiB envoyés.
- Interprétation : le tunnel PROD est établi et transporte du trafic ; le socle P1-S3 est satisfait pour ce peer.
```

6. **Avant / après** : quand le CdC demande un « avant / après » (Lynis, PingCastle, BloodHound, Prowler, services, Kerberoasting), faire la capture « avant » **avant** de toucher à quoi que ce soit. Elle ne peut pas être refaite ensuite.

### Où ranger les sorties texte

Les sorties de commandes (rapports Lynis, `openssl verify`, `nft list ruleset`…) sont aussi enregistrées en texte, à côté de la capture :

```bash
commande | tee evidence/P2/P2-S1-01_atl-web-{{GRPnn}}_20261215_zakaria.txt
```

Le texte sert de preuve vérifiable ; la capture sert au rapport.

## 3. Les commits 💾

Chaque commit est annoncé par un encadré :

> [!success] 💾 COMMIT
> **Branche :** `feat/zakaria/p1-nginx-tls`
> **Fichiers :** `web/nginx/atlaslog.conf`, `evidence/P1/P1-S2-01_...png`
> **Message :** `feat(p1-s2): nginx TLS 1.2+ et redirection 80->443`
> **Avant de pousser :** vérifier qu'aucun secret n'est présent (`gitleaks git --staged --redact --no-banner`).

### Règles de commit

- Message au format **Conventional Commits** : `<type>(<id-exigence>): <description courte>`
  - `feat` : nouvelle configuration ; `fix` : correction ; `docs` : documentation ; `test` : preuve ou résultat de test ; `chore` : outillage.
- Chaque membre commite **sous son vrai nom** (CdC §5.2) : `git config user.name "Prenom Nom"`.
- Une branche par tâche : `feat/<prenom>/<id>-<sujet>`. Jamais de commit direct sur `main`.
- Merge **uniquement** par Pull Request approuvée par le relecteur indiqué dans l'étape (CdC §5.2 : revue croisée).
- **Jamais dans le dépôt** : clés privées (`*.key`, `private.key`, clés WireGuard), mots de passe, fichiers `.env`, exports `config.xml` d'OPNsense non nettoyés, dumps mémoire (`.vmem`, `.raw`), fichiers `.kdbx`. Le `.gitignore` et `gitleaks` les bloquent (voir [Depot-GitHub](../03-Equipe-et-depot/Depot-GitHub.md)).

### Commandes types

```bash
# Sur votre PC (hôte), dans le dossier du dépôt
git switch main && git pull
git switch -c feat/zakaria/p1-s2-nginx-tls
# ... copier les fichiers de configuration et les preuves ...
git add web/nginx/atlaslog.conf evidence/P1/
gitleaks git --staged --redact --no-banner -v          # doit afficher "no leaks found"
git commit -m "feat(p1-s2): nginx TLS 1.2+ et redirection 80->443"
git push -u origin feat/zakaria/p1-s2-nginx-tls
# puis ouvrir la Pull Request sur GitHub, relecteur = celui indiqué dans l'étape
```

> [!tip] Récupérer un fichier d'une VM vers votre PC
> `scp` depuis `atl-admin` est la seule voie SSH autorisée. Pour une VM de votre propre PC, le plus simple est d'afficher le fichier (`cat`) et de le copier, ou d'utiliser un dossier partagé VMware **en lecture seule**, désactivé après usage.

## 4. Gestion des secrets

| Secret | Où il vit | Référence dans les documents |
|---|---|---|
| Mots de passe des comptes | KeePassXC `zals.kdbx` partagé hors dépôt | `<VAULT:linux/zakaria>` |
| Clés privées WireGuard | sur chaque VM et dans OPNsense uniquement | `<VAULT:wg/atl-web-private>` (copie de secours) |
| Clé privée de l'AC racine | VM `atl-rca` (chiffrée) + clé USB de secours | `<VAULT:pki/root-passphrase>` |
| Clé de secours LUKS | KeePassXC + papier sous enveloppe | `<VAULT:luks/db-recovery>` |
| Clés AWS | aucune clé longue durée pour les humains (MFA + rôles) ; `svc-backup` dans `/etc/restic/env` (chmod 600) | `<VAULT:aws/svc-backup>` |

Le fichier `zals.kdbx` est partagé par un canal privé (clé USB ou drive personnel), **jamais** par le dépôt. Son mot de passe maître est communiqué de vive voix.

## 5. Encadrés de blocage

> [!danger] ⛔ NE PAS COMMENCER AVANT…
> Ces encadrés indiquent une dépendance stricte. Les ignorer casse l'ordre socle → challenge → bonus exigé.
