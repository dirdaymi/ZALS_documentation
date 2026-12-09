---
titre: P2 — Systèmes d'exploitation (socle)
jalon: J3
exigences: P2-S1, P2-S2, P2-S3, P2-S4
tags: [zals, playbook, p2, socle]
---

# P2 — Systèmes d'exploitation (socle)

> [!abstract] Objectif
> Chaque VM Linux atteint un indice de durcissement Lynis ≥ 75, n'accepte SSH que par clé depuis `atl-admin`, n'exécute que des services justifiés, et réserve `sudo` au groupe `zals-admins` avec journalisation.

> [!danger] ⛔ NE PAS COMMENCER AVANT
> P1 validé (checklist signée). Le Lynis « avant » a été fait en P0-07f.

**VM concernées** (« chaque VM Linux », CdC §4.2) :

| VM | Responsable | Relecteur |
|---|---|---|
| atl-web, atl-db | Zakaria | Anouar |
| atl-siem, atl-admin | Louki | Zakaria |
| atl-cli, atl-rca, atl-ica (et atl-k3s en bonus) | Anouar | Louki |

> [!note] OPNsense et le DC
> OPNsense n'est pas une VM Linux : checklist de durcissement dédiée (écart E-13). Le durcissement du DC Windows est un **bonus** (P2-B1), traité dans [B-Bonus](B-Bonus.md).

---

## P2-S1a — Lynis « avant »

| | |
|---|---|
| **Où** | chaque VM Linux, juste après son installation (P0-07f) |

```bash
# [atl-<role>-{{GRPnn}}] en tant que <prenom>.{{nom}}
sudo apt install -y git
sudo git clone https://github.com/CISOfy/lynis /opt/lynis      # version la plus récente (celle d'Ubuntu est ancienne)
cd /opt/lynis && sudo git log -1 --format=%cd                   # noter la date de la version
sudo ./lynis audit system --quick | tee ~/P2-S1-avant_$(hostname)_$(date +%Y%m%d).txt
sudo cp /var/log/lynis-report.dat ~/lynis-report-avant_$(hostname).dat
grep -i "hardening index" ~/P2-S1-avant_*.txt
```

> [!example] 📸 CAPTURE `P2-S1-01` — Lynis avant
> **Quoi :** fin du rapport avec « Hardening index » et le hostname dans l'invite.
> **Fichier :** `evidence/P2/P2-S1-01_<vm>_AAAAMMJJ_<prenom>.png` + le `.txt` complet
> **Rapport :** P2, tableau « score avant / après » par VM.

> [!success] 💾 COMMIT
> **Branche :** `test/<prenom>/p2-lynis-avant` · **Fichiers :** `systems/lynis/avant/<vm>.txt`, captures · **Message :** `test(p2-s1): lynis avant durcissement <vm> (score XX)`

---

## P2-S4 — Comptes, groupe et sudo (à faire en premier : SSH en dépend)

| | |
|---|---|
| **Exigence** | P2-S4 |

```bash
# [chaque VM Linux] root
groupadd --system zals-admins
for u in soufiane louki zakaria anouar; do
  id "$u.{{nom}}" >/dev/null 2>&1 || adduser --gecos "" --disabled-password "$u.{{nom}}"
  usermod -aG zals-admins "$u.{{nom}}"
done
# retirer les comptes du groupe sudo par défaut d'Ubuntu (l'accès passe par zals-admins)
for u in $(getent group sudo | cut -d: -f4 | tr ',' ' '); do gpasswd -d "$u" sudo; done
```

Mot de passe de chaque compte (nécessaire à `sudo`) : chaque membre définit le sien avec `passwd` lors de sa première connexion (`<VAULT:linux/<vm>/<prenom>>`).

`/etc/sudoers.d/10-zals` (créé avec `visudo -f /etc/sudoers.d/10-zals`) :

```sudoers
# ZALS — seul le groupe zals-admins peut élever ses privilèges
Defaults    use_pty
Defaults    logfile="/var/log/sudo.log"
Defaults    log_year, log_host
Defaults    timestamp_timeout=5
Defaults    passwd_tries=3
%zals-admins ALL=(ALL:ALL) ALL
```

```bash
chmod 440 /etc/sudoers.d/10-zals
visudo -c                                     # "parsed OK"
```

**Explication** : `use_pty` empêche un processus lancé par sudo de détourner le terminal ; `logfile` journalise chaque commande dans `/var/log/sudo.log` en plus de `journalctl` ; `timestamp_timeout=5` impose de retaper le mot de passe après 5 minutes.

**Test (compte hors groupe)**

```bash
adduser --gecos "" --disabled-password test.nonadmin
su - test.nonadmin -c "sudo -n id"            # attendu : "test.nonadmin is not in the sudoers file" (ou "a password is required" puis refus)
sudo -l -U test.nonadmin                      # attendu : "not allowed to run sudo"
sudo tail -5 /var/log/sudo.log                # commandes des membres journalisées
sudo journalctl _COMM=sudo --since "10 min ago" | tail
deluser --remove-home test.nonadmin
```

> [!example] 📸 CAPTURE `P2-S4-01` — sudo restreint et journalisé
> **Quoi :** `cat /etc/sudoers.d/10-zals`, `getent group zals-admins sudo`, le refus pour `test.nonadmin`, extrait de `/var/log/sudo.log`.
> **Fichier :** `evidence/P2/P2-S4-01_<vm>_AAAAMMJJ_<prenom>.png`

---

## P2-S2 — SSH durci

| | |
|---|---|
| **Exigence** | P2-S2 |
| **Règle** | SSH accepté uniquement depuis `atl-admin` (10.100.0.4), par clé, pour le groupe `zals-admins` |

### Clés des membres (sur atl-admin)

Chaque membre, **dans sa propre session** sur `atl-admin` :

```bash
# [atl-admin-{{GRPnn}}] en tant que <prenom>.{{nom}}
ssh-keygen -t ed25519 -a 100 -C "<prenom>.{{nom}}@atl-admin-{{GRPnn}}"    # phrase de passe → <VAULT:ssh/<prenom>>
cat ~/.ssh/id_ed25519.pub          # clé PUBLIQUE à déposer sur les VM
```

Les clés publiques sont versionnées dans `systems/ssh/authorized_keys/<prenom>.pub` (non secrètes).

### Configuration sur chaque VM Linux (sauf atl-rca, atl-ica : pas de serveur SSH)

```bash
# [VM] root — déposer les clés publiques (par la console VMware la première fois)
for u in soufiane louki zakaria anouar; do
  install -d -m 700 -o "$u.{{nom}}" -g "$u.{{nom}}" "/home/$u.{{nom}}/.ssh"
  install -m 600 -o "$u.{{nom}}" -g "$u.{{nom}}" "/tmp/$u.pub" "/home/$u.{{nom}}/.ssh/authorized_keys"
done
```

`/etc/issue.net` :

```text
**********************************************************************
*  Systeme AtlasLog ({{GRPnn}}) - acces reserve aux administrateurs   *
*  autorises. Toute connexion est journalisee et analysee.           *
*  Tout acces non autorise est interdit et sera poursuivi.           *
**********************************************************************
```

`/etc/ssh/sshd_config.d/99-zals.conf` :

```sshd
# ZALS — durcissement SSH (P2-S2) — chaque ligne est commentée dans systems/ssh/README.md
PermitRootLogin no
PubkeyAuthentication yes
PasswordAuthentication no
KbdInteractiveAuthentication no
AuthenticationMethods publickey
PermitEmptyPasswords no
AllowGroups zals-admins
MaxAuthTries 3
LoginGraceTime 30
MaxSessions 2
ClientAliveInterval 300
ClientAliveCountMax 2
X11Forwarding no
AllowTcpForwarding no
AllowAgentForwarding no
PermitTunnel no
Banner /etc/issue.net
LogLevel VERBOSE
```

```bash
sshd -t && systemctl restart ssh
sshd -T | egrep -i "permitrootlogin|passwordauthentication|allowgroups|authenticationmethods|banner|maxauthtries"
```

| Directive | Effet |
|---|---|
| `PermitRootLogin no` | root interdit |
| `PasswordAuthentication no` + `KbdInteractiveAuthentication no` | aucune authentification par mot de passe |
| `AuthenticationMethods publickey` | seule la clé est acceptée (TOTP s'ajoutera en bonus) |
| `AllowGroups zals-admins` | liste d'utilisateurs restreinte |
| `MaxAuthTries 3`, `LoginGraceTime 30` | limite les essais |
| `AllowTcpForwarding no`, `X11Forwarding no` | pas de tunnel détourné à travers SSH |
| `LogLevel VERBOSE` | journalise l'empreinte de la clé utilisée (utile au SIEM) |

> [!warning] Ne pas se couper
> Garder la console VMware ouverte pendant le redémarrage de `ssh`. Tester une connexion par clé depuis `atl-admin` **avant** de fermer la session.

### Tests (depuis atl-admin)

```bash
# [atl-admin-{{GRPnn}}] en tant que zakaria.{{nom}}
ssh zakaria.{{nom}}@10.100.0.66 hostname                                   # attendu : bannière puis atl-web-{{GRPnn}}
ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password zakaria.{{nom}}@10.100.0.66
#   attendu : "Permission denied (publickey)."
ssh root@10.100.0.66                                                       # attendu : refus
```

```bash
# [atl-web] — trace côté serveur
sudo journalctl -u ssh --since "5 min ago" | egrep "Accepted|Failed|Invalid|Connection closed"
```

> [!example] 📸 CAPTURE `P2-S2-01` — sshd_config
> **Quoi :** `sshd -T | egrep …` (configuration effective).
> **Fichier :** `evidence/P2/P2-S2-01_<vm>_AAAAMMJJ_<prenom>.png`

> [!example] 📸 CAPTURE `P2-S2-02` — Échec par mot de passe (preuve exigée)
> **Quoi :** la tentative par mot de passe refusée (« Permission denied (publickey) ») et la connexion par clé réussie, avec la bannière.
> **Fichier :** `evidence/P2/P2-S2-02_atl-admin-{{GRPnn}}_AAAAMMJJ_<prenom>.png`

> [!success] 💾 COMMIT
> **Branche :** `feat/<prenom>/p2-s2-ssh` · **Fichiers :** `systems/ssh/99-zals.conf`, `systems/ssh/issue.net`, `systems/ssh/authorized_keys/*.pub`, `systems/ssh/README.md`, `systems/sudo/10-zals` · **Message :** `feat(p2-s2,p2-s4): SSH par cle depuis atl-admin et sudo par groupe`

---

## P2-S3 — Inventaire et désactivation des services

### Avant

```bash
# [VM] — AVANT
{ date; hostname; echo "== TCP =="; sudo ss -tlnp; echo "== UDP =="; sudo ss -ulnp;
  echo "== Services actifs =="; systemctl list-units --type=service --state=running --no-pager;
  echo "== Services activés au démarrage =="; systemctl list-unit-files --type=service --state=enabled --no-pager; } \
  | tee ~/P2-S3-avant_$(hostname).txt
```

### Décisions (à compléter pour chaque VM dans `systems/services/<vm>.md`)

| Service | Utile ? | Décision | Justification |
|---|---|---|---|
| `ssh` | oui | garder | administration (P2-S2) |
| `nftables` | oui | garder | pare-feu local (P1-S5) |
| `chrony` | oui | garder | heure (journaux, Kerberos) |
| `systemd-resolved` | oui | garder | DNS via OPNsense |
| `wg-quick@wg0` | oui (sauf siem/admin) | garder | tunnel |
| `open-vm-tools` | oui | garder | intégration VMware |
| `unattended-upgrades` | oui | garder | correctifs de sécurité |
| `snapd` | non (oui sur atl-admin : Firefox) | **désactiver** | surface inutile sur un serveur |
| `multipathd` | non | **désactiver** | pas de SAN |
| `ModemManager` | non | **désactiver** (si présent) | pas de modem |
| `udisks2` | non | **désactiver** | pas de disque amovible sur un serveur |
| `apport` | non | **désactiver** | rapports de plantage contenant des données |
| `cups`, `avahi-daemon` | non | **désactiver** (si présents) | impression, découverte réseau |
| `nginx`, `atlasapp` | web uniquement | garder sur web | service métier |
| `postgresql` | db uniquement | garder sur db | service métier |

```bash
# [VM serveur] root — adapter à la liste de la VM
systemctl disable --now snapd.service snapd.socket snapd.seeded.service 2>/dev/null
systemctl disable --now multipathd.service multipathd.socket ModemManager.service udisks2.service apport.service 2>/dev/null
systemctl mask snapd.service multipathd.service 2>/dev/null
```

### Après

Rejouer la commande « Avant » en remplaçant `avant` par `apres`, puis comparer :

```bash
diff ~/P2-S3-avant_$(hostname).txt ~/P2-S3-apres_$(hostname).txt
```

**Critère** : seuls les ports et services justifiés dans le tableau restent actifs. Par exemple, sur atl-web : `22` (wg0), `8080`, `8443`, `127.0.0.1:5000`, `127.0.0.53:53` (résolveur local).

> [!example] 📸 CAPTURE `P2-S3-01` et `P2-S3-02` — Services avant / après
> **Quoi :** `ss -tlnp` et la liste des services actifs, avant puis après.
> **Fichier :** `evidence/P2/P2-S3-0<1|2>_<vm>_AAAAMMJJ_<prenom>.png` + `.txt`

---

## P2-S1b — Durcissement et Lynis « après » (≥ 75)

### Base commune de durcissement

Script `systems/hardening/ubuntu-baseline.sh` (à exécuter sur chaque VM Linux, **ligne par ligne la première fois** pour comprendre chaque mesure) :

```bash
#!/usr/bin/env bash
# [VM Linux] root — ZALS baseline de durcissement Ubuntu 24.04
set -euo pipefail

# 1. Paquets d'audit et de contrôle
apt install -y auditd audispd-plugins libpam-pwquality apt-listchanges needrestart \
               debsums acct sysstat rkhunter apt-show-versions

# 2. Paramètres noyau
cat > /etc/sysctl.d/99-zals.conf <<'EOF'
# Réseau
net.ipv4.ip_forward = 0
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
net.ipv4.conf.all.secure_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.default.send_redirects = 0
net.ipv4.conf.all.accept_source_route = 0
net.ipv4.conf.all.log_martians = 1
net.ipv4.conf.default.log_martians = 1
net.ipv4.conf.all.rp_filter = 2
net.ipv4.icmp_echo_ignore_broadcasts = 1
net.ipv4.icmp_ignore_bogus_error_responses = 1
net.ipv4.tcp_syncookies = 1
net.ipv6.conf.all.disable_ipv6 = 1
net.ipv6.conf.default.disable_ipv6 = 1
# Noyau
kernel.kptr_restrict = 2
kernel.dmesg_restrict = 1
kernel.sysrq = 0
kernel.yama.ptrace_scope = 1
kernel.unprivileged_bpf_disabled = 1
fs.suid_dumpable = 0
fs.protected_hardlinks = 1
fs.protected_symlinks = 1
fs.protected_fifos = 2
fs.protected_regular = 2
EOF
sysctl --system

# 3. Pas de fichiers core
echo "* hard core 0" > /etc/security/limits.d/99-zals.conf

# 4. umask et vieillissement des mots de passe
sed -i 's/^UMASK.*/UMASK\t\t027/' /etc/login.defs
sed -i 's/^PASS_MAX_DAYS.*/PASS_MAX_DAYS\t90/' /etc/login.defs
sed -i 's/^PASS_MIN_DAYS.*/PASS_MIN_DAYS\t1/'  /etc/login.defs
sed -i 's/^PASS_WARN_AGE.*/PASS_WARN_AGE\t14/' /etc/login.defs

# 5. Qualité des mots de passe locaux
sed -i 's/^# *minlen.*/minlen = 12/' /etc/security/pwquality.conf
sed -i 's/^# *minclass.*/minclass = 3/' /etc/security/pwquality.conf

# 6. Bannières locales
cp /etc/issue.net /etc/issue

# 7. Modules inutiles (stockage USB, systèmes de fichiers rares)
cat > /etc/modprobe.d/99-zals.conf <<'EOF'
install usb-storage /bin/false
install cramfs /bin/false
install freevxfs /bin/false
install hfs /bin/false
install hfsplus /bin/false
install udf /bin/false
install dccp /bin/false
install sctp /bin/false
EOF

# 8. /tmp en tmpfs sans exécution
systemctl enable tmp.mount 2>/dev/null || true
mkdir -p /etc/systemd/system/tmp.mount.d
printf '[Mount]\nOptions=mode=1777,strictatime,nosuid,nodev,noexec,size=512M\n' > /etc/systemd/system/tmp.mount.d/options.conf

# 9. auditd : règles de base (connexions, sudo, fichiers sensibles)
cat > /etc/audit/rules.d/99-zals.rules <<'EOF'
-w /etc/passwd -p wa -k identite
-w /etc/shadow -p wa -k identite
-w /etc/group -p wa -k identite
-w /etc/sudoers -p wa -k sudo
-w /etc/sudoers.d/ -p wa -k sudo
-w /etc/ssh/sshd_config -p wa -k ssh
-w /etc/ssh/sshd_config.d/ -p wa -k ssh
-w /var/log/sudo.log -p wa -k sudo
-w /etc/nftables.conf -p wa -k pare-feu
-a always,exit -F arch=b64 -S execve -F euid=0 -F auid>=1000 -F auid!=unset -k exec-root
EOF
augenrules --load
systemctl enable --now auditd acct sysstat

# 10. Droits sur les fichiers sensibles
chmod 600 /etc/crontab ; chmod 700 /etc/cron.d /etc/cron.daily /etc/cron.hourly /etc/cron.weekly /etc/cron.monthly
chmod 750 /home/*

echo "Baseline appliquée. Redémarrer, puis relancer Lynis."
```

> [!warning] Exceptions par VM
> - `atl-rca`, `atl-ica` : `usb-storage` est **nécessaire** (clé USB de transfert). Ne pas appliquer la ligne `install usb-storage` sur ces deux VM ; le justifier dans le rapport.
> - `atl-cli` : outils d'attaque installés volontairement (nmap, hydra) : justifier les avertissements Lynis correspondants.
> - `atl-k3s` (bonus) : K3s a besoin du routage : remplacer `net.ipv4.ip_forward = 0` par `1` et ne pas désactiver IPv6 si le cluster l'utilise.
> - `net.ipv4.conf.all.rp_filter = 2` (mode souple) : le mode strict peut bloquer les réponses avec le routage de `wg-quick` ⚠.
> - `/tmp` en `noexec` : si une installation échoue (`apt`), remonter temporairement : `mount -o remount,exec /tmp`.

### Lynis après et itération

```bash
# [VM] après redémarrage
cd /opt/lynis && sudo git pull
sudo ./lynis audit system --quick | tee ~/P2-S1-apres_$(hostname)_$(date +%Y%m%d).txt
grep -i "hardening index" ~/P2-S1-apres_*.txt
sudo grep "^suggestion" /var/log/lynis-report.dat | cut -d'|' -f2-3    # suggestions restantes
```

Tant que le score est < 75 : traiter les suggestions une par une, en notant chaque mesure dans `systems/lynis/remediations-<vm>.md` :

```markdown
| ID Lynis | Suggestion | Mesure appliquée | Commande / fichier | Score après |
|---|---|---|---|---|
| SSH-7408 | Consider hardening SSH configuration | MaxSessions 2 | 99-zals.conf | 71 |
| AUTH-9230 | Configure password hashing rounds | SHA_CRYPT_MIN_ROUNDS 5000 dans login.defs | /etc/login.defs | 74 |
| … | | | | |
```

Les suggestions volontairement non traitées sont listées avec leur justification (ex. « séparer /var sur une partition » : non applicable à une VM de démonstration).

> [!example] 📸 CAPTURE `P2-S1-02` — Lynis après
> **Quoi :** « Hardening index : ≥ 75 » avec le hostname.
> **Fichier :** `evidence/P2/P2-S1-02_<vm>_AAAAMMJJ_<prenom>.png` + `.txt`
> **Rapport :** P2, tableau avant/après et liste des remédiations.

> [!success] 💾 COMMIT
> **Branche :** `feat/<prenom>/p2-s1-hardening-<vm>` · **Fichiers :** `systems/hardening/ubuntu-baseline.sh`, `systems/lynis/apres/<vm>.txt`, `systems/lynis/remediations-<vm>.md`, `systems/services/<vm>.md`, preuves · **Message :** `feat(p2-s1): durcissement <vm>, lynis XX -> YY`

---

## Durcissement d'OPNsense (écart E-13 : à la place de Lynis)

| Contrôle | Vérification | Capture |
|---|---|---|
| Firmware à jour | `System → Firmware → Status` | ☐ |
| GUI uniquement sur LAN, HTTPS, certificat de la PKI | `System → Settings → Administration` | ☐ |
| SSH désactivé | idem | ☐ |
| Compte root non utilisé au quotidien, compte nominatif `louki.{{nom}}` | `System → Access → Users` | ☐ |
| Journalisation distante vers le SIEM | `System → Settings → Logging → Remote` | ☐ |
| Sauvegarde chiffrée de la configuration | `System → Configuration → Backups` | ☐ |
| Pas de règle « any → any pass » | revue des règles P1-S5 | ☐ |

---

## ✅ Checklist de sortie de P2 (J3)

- [ ] Lynis avant (P0) et après pour **chaque** VM Linux, score ≥ 75
- [ ] Remédiations documentées par VM
- [ ] SSH : refus par mot de passe prouvé, root refusé, `AllowGroups zals-admins`, bannière
- [ ] Services avant/après par VM, chaque service restant justifié
- [ ] sudo : refus pour un compte hors groupe, journal des commandes
- [ ] Checklist OPNsense remplie

Signature du relecteur : ______________ Date : ______
