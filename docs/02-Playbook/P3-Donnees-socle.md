---
titre: P3 — Sécurité de la donnée (socle)
jalon: J4
exigences: P3-S1, P3-S2, P3-S3
tags: [zals, playbook, p3, socle]
---

# P3 — Sécurité de la donnée (socle)

> [!abstract] Objectif
> Les données de PostgreSQL sont sur un volume LUKS2 illisible VM éteinte, avec une clé de secours hors VM ; les mots de passe applicatifs sont hachés en bcrypt coût 12 ; une sauvegarde 3-2-1 automatique existe et une restauration complète a réussi.

> [!danger] ⛔ NE PAS COMMENCER AVANT
> P2 validé. Pour P3-S3 : le bucket `atlaslog-backup-{{grpnn}}` et l'utilisateur IAM `svc-backup` créés par Anouar ([P6-Cloud-socle — §P6-S1b — Bucket de sauvegarde et identité svc-backup](P6-Cloud-socle.md)).

| Étape | Responsable | Relecteur |
|---|---|---|
| P3-S1 LUKS | Zakaria | Louki |
| PostgreSQL + application | Zakaria | Anouar |
| P3-S2 bcrypt | Zakaria | Soufiane |
| P3-S3 sauvegardes 3-2-1 | Zakaria (S3 : Anouar) | Anouar |

---

## P3-S1 — Volume LUKS2 sur atl-db

| | |
|---|---|
| **Où** | atl-db, disque de 10 Go ajouté en P0 (`/dev/sdb`) |
| **Important** | à faire **avant** l'installation de PostgreSQL |

### 1. Créer le volume

```bash
# [atl-db-{{GRPnn}}] root
apt install -y cryptsetup
lsblk                                         # repérer le disque vide de 10 Go : /dev/sdb ⚠ vérifier !
cryptsetup luksFormat --type luks2 --cipher aes-xts-plain64 --key-size 512 \
  --hash sha512 --pbkdf argon2id /dev/sdb
#   → taper YES, puis la phrase principale (≥ 20 caractères) → <VAULT:luks/db-principale>
```

### 2. Ajouter la clé de secours (stockée hors VM)

```bash
# [atl-db] root — générer la clé de secours et l'afficher UNE SEULE FOIS
openssl rand -base64 32
#   → la recopier immédiatement dans <VAULT:luks/db-secours> ET sur papier sous enveloppe (conservée par Louki)
cryptsetup luksAddKey /dev/sdb                # 1re invite : phrase principale ; 2e : clé de secours
cryptsetup luksDump /dev/sdb | egrep "Version|Cipher|PBKDF|^  [0-9]: luks2"
#   attendu : 2 keyslots (0 = principale, 1 = secours)
```

### 3. Sauvegarder l'en-tête LUKS (hors VM)

```bash
cryptsetup luksHeaderBackup /dev/sdb --header-backup-file /root/db-luks-header.img
sha256sum /root/db-luks-header.img
# copier ce fichier dans le coffre (pièce jointe KeePassXC <VAULT:luks/db-header>), puis :
shred -u /root/db-luks-header.img
```

**Explication** : un en-tête LUKS endommagé rend les données irrécupérables, même avec la bonne clé. Sa sauvegarde, avec la clé de secours, permet la reprise (challenge P3-C2).

### 4. Formater et monter sur le répertoire de PostgreSQL

```bash
cryptsetup open /dev/sdb pgdata
mkfs.ext4 -L pgdata /dev/mapper/pgdata
mkdir -p /var/lib/postgresql
UUID=$(blkid -s UUID -o value /dev/sdb)
echo "pgdata UUID=$UUID none luks,discard" >> /etc/crypttab
echo "/dev/mapper/pgdata /var/lib/postgresql ext4 defaults,nodev,nosuid,noexec 0 2" >> /etc/fstab
systemctl daemon-reload
mount /var/lib/postgresql && df -h /var/lib/postgresql
```

### 5. Procédure de déchiffrement au démarrage (à écrire dans `data/luks/procedure-demarrage.md`)

1. Démarrer `atl-db` depuis VMware (PC de Zakaria).
2. La console affiche `Please enter passphrase for disk pgdata` : saisir la phrase principale (`<VAULT:luks/db-principale>`).
3. Le volume est ouvert, monté sur `/var/lib/postgresql`, puis PostgreSQL démarre.
4. Vérifier : `lsblk`, `systemctl status postgresql`.
5. Si la phrase principale est perdue : utiliser la clé de secours (P3-C2).

**Vérification « illisible VM éteinte »**

```bash
# [atl-db] root — démonstration : volume fermé = données inaccessibles
systemctl stop postgresql ; umount /var/lib/postgresql ; cryptsetup close pgdata
lsblk -f /dev/sdb                      # FSTYPE crypto_LUKS
mount /dev/sdb /mnt                    # attendu : "unknown filesystem type 'crypto_LUKS'"
hexdump -C /dev/sdb | sed -n '1,4p'    # en-tête LUKS, puis données chiffrées illisibles
strings /dev/sdb | grep -i -m3 "TEST-" # attendu : aucune donnée client en clair
cryptsetup open /dev/sdb pgdata && mount /var/lib/postgresql && systemctl start postgresql
```

(La dernière commande `strings` prend son sens après le chargement des données au §P3-S2.)

> [!example] 📸 CAPTURE `P3-S1-01` — lsblk et luksDump (preuve exigée)
> **Quoi :** `lsblk -f` (pile `sdb → crypto_LUKS → pgdata → /var/lib/postgresql`) et `cryptsetup luksDump /dev/sdb` (LUKS2, aes-xts, argon2id, 2 keyslots).
> **Fichier :** `evidence/P3/P3-S1-01_atl-db-{{GRPnn}}_AAAAMMJJ_zakaria.png`

> [!example] 📸 CAPTURE `P3-S1-02` — Volume illisible fermé
> **Quoi :** l'échec du `mount`, le `hexdump` et l'absence de résultat `strings`.
> **Fichier :** `evidence/P3/P3-S1-02_atl-db-{{GRPnn}}_AAAAMMJJ_zakaria.png`

> [!example] 📸 CAPTURE `P3-S1-03` — Invite de déchiffrement au démarrage
> **Quoi :** console VMware de atl-db au démarrage, invite de phrase de passe pour `pgdata`.
> **Fichier :** `evidence/P3/P3-S1-03_atl-db-{{GRPnn}}_AAAAMMJJ_zakaria.png`

> [!success] 💾 COMMIT
> **Branche :** `feat/zakaria/p3-s1-luks` · **Fichiers :** `data/luks/procedure-demarrage.md`, `data/luks/crypttab.example`, `data/luks/README.md` (paramètres expliqués), preuves · **Message :** `feat(p3-s1): volume LUKS2 pour PostgreSQL et procedure de deverrouillage`
> **Interdit :** en-tête LUKS, phrase de passe, clé de secours.

---

## PostgreSQL 16 sur atl-db

### 1. Installation et certificat TLS

```bash
# [atl-db] root — /var/lib/postgresql est déjà monté sur le volume LUKS
apt install -y postgresql
pg_lsclusters                          # 16 main online, /var/lib/postgresql/16/main
mkdir -p /etc/systemd/system/postgresql@.service.d
printf '[Unit]\nRequiresMountsFor=/var/lib/postgresql\n' > /etc/systemd/system/postgresql@.service.d/luks.conf
systemctl daemon-reload
```

Certificat serveur `atl-db-{{GRPnn}}.{{grpnn}}.atlaslog.local` : même procédure que [P1-Reseau-socle — §6.4 Émettre les certificats serveur](P1-Reseau-socle.md) (CSR générée sur atl-db, signée sur atl-ica avec un fichier `ext/atl-db.ext` dont le SAN est `DNS:atl-db-{{GRPnn}}.{{grpnn}}.atlaslog.local, IP:10.100.0.67`).

```bash
install -o postgres -g postgres -m 600 atl-db.key.pem  /etc/postgresql/16/main/server.key
install -o postgres -g postgres -m 644 atl-db.cert.pem /etc/postgresql/16/main/server.crt
```

### 2. Configuration

`/etc/postgresql/16/main/conf.d/99-zals.conf` :

```ini
listen_addresses        = '10.100.0.67'       # uniquement l'adresse du tunnel (pas localhost réseau, pas la carte NAT)
port                    = 5432
password_encryption     = scram-sha-256
ssl                     = on
ssl_cert_file           = '/etc/postgresql/16/main/server.crt'
ssl_key_file            = '/etc/postgresql/16/main/server.key'
ssl_min_protocol_version = 'TLSv1.2'
log_connections         = on
log_disconnections      = on
log_line_prefix         = '%m [%p] user=%u db=%d host=%h '
log_statement           = 'ddl'
```

`/etc/postgresql/16/main/pg_hba.conf` (remplacer le contenu) :

```text
# TYPE   DATABASE   USER       ADDRESS            METHOD
local    all        postgres                      peer
local    all        all                           peer
hostssl  atlasapp   svc-web    10.100.0.66/32     scram-sha-256
# (bonus K3s) hostssl atlasapp svc-web 10.100.0.130/32 scram-sha-256
# tout le reste est refusé implicitement
```

```bash
systemctl restart postgresql@16-main
ss -tlnp | grep 5432                   # 10.100.0.67:5432 uniquement
```

### 3. Base, rôle applicatif et schéma

```bash
# [atl-db] root
sudo -u postgres psql <<'SQL'
CREATE ROLE "svc-web" LOGIN PASSWORD '<VAULT:db/svc-web>';     -- remplacer par le mot de passe du coffre, ne pas laisser dans l'historique
CREATE DATABASE atlasapp OWNER postgres;
\c atlasapp
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE TABLE app_user (
  id            serial PRIMARY KEY,
  username      text UNIQUE NOT NULL,
  password_hash text NOT NULL CHECK (password_hash LIKE '$2b$12$%'),
  role          text NOT NULL DEFAULT 'agent',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE customer (
  id           serial PRIMARY KEY,
  full_name    text NOT NULL,
  email        text NOT NULL,
  phone        text,
  national_id  text NOT NULL,
  card_number  text NOT NULL,
  city         text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
GRANT CONNECT ON DATABASE atlasapp TO "svc-web";
GRANT USAGE ON SCHEMA public TO "svc-web";
GRANT SELECT, INSERT, UPDATE ON app_user, customer TO "svc-web";
GRANT USAGE ON SEQUENCE app_user_id_seq, customer_id_seq TO "svc-web";
SQL
history -c
```

**Explication** : `svc-web` peut lire et écrire les données mais ne peut ni créer, ni supprimer, ni modifier de table (moindre privilège, politique ZT-2). La contrainte `CHECK` interdit physiquement l'insertion d'un mot de passe qui ne serait pas un hachage bcrypt de coût 12.

---

## P3-S2 — Application avec mots de passe en bcrypt (coût 12)

| | |
|---|---|
| **Où** | atl-web |

### 1. Secrets de l'application (en attendant Secrets Manager, challenge P6-C1)

```bash
# [atl-web] root
install -d -m 750 -o root -g atlasapp /etc/atlasapp
cat > /etc/atlasapp/env <<'EOF'
DB_HOST=10.100.0.67
DB_NAME=atlasapp
DB_USER=svc-web
DB_PASSWORD=<VAULT:db/svc-web>
DB_SSLMODE=verify-full
DB_SSLROOTCERT=/etc/ssl/certs/ca-certificates.crt
FLASK_SECRET_KEY=<VAULT:web/flask-secret>
EOF
chmod 640 /etc/atlasapp/env ; chown root:atlasapp /etc/atlasapp/env
```

> [!warning] `verify-full`
> Le client vérifie que le certificat de la base est signé par notre PKI **et** que le nom correspond. `DB_HOST` doit donc être le nom DNS (`atl-db-{{GRPnn}}.{{grpnn}}.atlaslog.local`) ou l'IP présente dans le SAN (10.100.0.67, prévue dans `atl-db.ext`).

Ajouter dans `/etc/systemd/system/atlasapp.service`, section `[Service]` : `EnvironmentFile=/etc/atlasapp/env`.

### 2. Code de l'application

```bash
# [atl-web] root
/opt/atlasapp/venv/bin/pip install "psycopg[binary]" bcrypt faker
```

`/opt/atlasapp/app.py` (version dépôt : `web/app/app.py`) :

```python
"""AtlasLog — application métier de démonstration (groupe {{GRPnn}})."""
import os
import bcrypt
import psycopg
from flask import Flask, request, session, redirect, render_template_string, abort

app = Flask(__name__)
app.secret_key = os.environ["FLASK_SECRET_KEY"]
app.config.update(SESSION_COOKIE_SECURE=True, SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Strict")

BCRYPT_COST = 12  # exigence CdC P3-S2 : coût >= 12


def db():
    return psycopg.connect(
        host=os.environ["DB_HOST"], dbname=os.environ["DB_NAME"],
        user=os.environ["DB_USER"], password=os.environ["DB_PASSWORD"],
        sslmode=os.environ.get("DB_SSLMODE", "verify-full"),
        sslrootcert=os.environ.get("DB_SSLROOTCERT"),
    )


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode(), bcrypt.gensalt(rounds=BCRYPT_COST)).decode()


def check_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode(), hashed.encode())


def mask(value: str, visible: int = 4) -> str:
    """Masquage (challenge P3-C1) : n'affiche que les derniers caractères."""
    return "•" * max(len(value) - visible, 0) + value[-visible:]


LOGIN = """<h1>AtlasLog ({{GRPnn}})</h1><form method=post>
<input name=username placeholder=Identifiant> <input name=password type=password placeholder="Mot de passe">
<button>Connexion</button></form><p>{{ msg }}</p>"""

CLIENTS = """<h1>Clients</h1><p>Connecté : {{ user }} — <a href=/logout>Déconnexion</a></p>
<table border=1><tr><th>Nom</th><th>Email</th><th>Ville</th><th>Identifiant national</th><th>Carte</th></tr>
{% for c in rows %}<tr><td>{{c[0]}}</td><td>{{c[1]}}</td><td>{{c[2]}}</td><td>{{c[3]}}</td><td>{{c[4]}}</td></tr>{% endfor %}
</table>"""


@app.route("/", methods=["GET", "POST"])
def login():
    msg = ""
    if request.method == "POST":
        with db() as conn:
            row = conn.execute("SELECT password_hash FROM app_user WHERE username = %s",
                               (request.form.get("username", ""),)).fetchone()
        if row and check_password(request.form.get("password", ""), row[0]):
            session["user"] = request.form["username"]
            return redirect("/clients")
        msg = "Identifiants invalides"
    return render_template_string(LOGIN, msg=msg)


@app.get("/clients")
def clients():
    if "user" not in session:
        abort(401)
    masking = os.environ.get("MASKING", "on") == "on"
    with db() as conn:
        rows = conn.execute("SELECT full_name, email, city, national_id, card_number FROM customer ORDER BY id LIMIT 50").fetchall()
    if masking:
        rows = [(n, e, v, mask(nid), mask(card)) for (n, e, v, nid, card) in rows]
    return render_template_string(CLIENTS, rows=rows, user=session["user"])


@app.get("/logout")
def logout():
    session.clear()
    return redirect("/")
```

> [!note] Masquage
> La fonction `mask()` sert au challenge P3-C1. Pour la capture « avant » du challenge, on lancera temporairement l'application avec `MASKING=off`.

### 3. Script de hachage et données fictives

`/opt/atlasapp/seed.py` (version dépôt : `web/app/seed.py`) :

```python
"""Crée les comptes applicatifs (bcrypt coût 12) et 200 clients fictifs."""
import getpass
from faker import Faker
from app import db, hash_password

fake = Faker("fr_FR")
with db() as conn:
    for user in ("agent.zals", "superviseur.zals"):
        pwd = getpass.getpass(f"Mot de passe pour {user} (>= 12 caractères) : ")
        assert len(pwd) >= 12, "12 caractères minimum"
        conn.execute("INSERT INTO app_user(username, password_hash) VALUES (%s, %s) ON CONFLICT (username) DO NOTHING",
                     (user, hash_password(pwd)))
    for _ in range(200):
        conn.execute(
            "INSERT INTO customer(full_name, email, phone, national_id, card_number, city) VALUES (%s,%s,%s,%s,%s,%s)",
            (fake.name(), fake.email(), fake.phone_number(),
             "TEST-" + fake.bothify("??######").upper(),          # identifiant fictif marqué TEST-
             "TEST-4970" + fake.numerify("############"),          # carte fictive marquée TEST-
             fake.city()))
print("Données fictives chargées.")
```

```bash
# [atl-web] root
cd /opt/atlasapp && set -a && . /etc/atlasapp/env && set +a
./venv/bin/python seed.py                   # mots de passe → <VAULT:web/agent.zals>, <VAULT:web/superviseur.zals>
chown -R atlasapp:atlasapp /opt/atlasapp && systemctl daemon-reload && systemctl restart atlasapp
```

### 4. Vérifications (preuve P3-S2)

```bash
# [atl-db] root
sudo -u postgres psql atlasapp -c "SELECT username, left(password_hash, 7) AS prefixe, length(password_hash) AS longueur FROM app_user;"
#   attendu : $2b$12$ et longueur 60 pour chaque compte
sudo -u postgres psql atlasapp -c "SELECT count(*) AS hachages_non_conformes FROM app_user WHERE password_hash NOT LIKE '\$2b\$12\$%';"
#   attendu : 0
sudo -u postgres psql atlasapp -c "INSERT INTO app_user(username,password_hash) VALUES ('test','motdepasse');"
#   attendu : violation de la contrainte CHECK (un mot de passe en clair est impossible)
```

Depuis atl-cli : se connecter sur `https://www.{{grpnn}}.atlaslog.local` avec `agent.zals` → la liste des clients s'affiche. C'est le **flux métier complet** cli → OPNsense → web → OPNsense → db (P1-S3).

> [!example] 📸 CAPTURE `P3-S2-01` — Extrait anonymisé de la table (preuve exigée)
> **Quoi :** les trois requêtes ci-dessus (préfixes `$2b$12$`, 0 non conforme, refus du clair). Ne jamais montrer un hachage complet.
> **Fichier :** `evidence/P3/P3-S2-01_atl-db-{{GRPnn}}_AAAAMMJJ_zakaria.png`

> [!example] 📸 CAPTURE `P3-S2-02` — Script de hachage
> **Quoi :** fonctions `hash_password` / `check_password` et `BCRYPT_COST = 12` dans l'éditeur, plus l'écran de l'application connectée.
> **Fichier :** `evidence/P3/P3-S2-02_atl-web-{{GRPnn}}_AAAAMMJJ_zakaria.png`

> [!success] 💾 COMMIT
> **Branche :** `feat/zakaria/p3-s2-app-bcrypt` · **Fichiers :** `web/app/app.py`, `web/app/seed.py`, `web/app/requirements.txt`, `web/systemd/atlasapp.service`, `web/app/env.example` (valeurs `<VAULT:...>`), `db/postgresql/99-zals.conf`, `db/postgresql/pg_hba.conf`, `db/postgresql/schema.sql`, preuves · **Message :** `feat(p3-s2): application Flask, PostgreSQL TLS et bcrypt cout 12`

---

## P3-S3 — Sauvegarde 3-2-1 avec restic

### Architecture des 3 copies

| Copie | Support | Emplacement | Chiffrement |
|---|---|---|---|
| 1 (production) | disque LUKS de atl-db | `/var/lib/postgresql` | LUKS |
| 2 (locale, autre support) | **3e disque virtuel stocké sur un disque/clé USB externe du PC de Zakaria** | `/srv/backup` sur atl-db | restic (AES-256) |
| 3 (hors site) | AWS S3 | `atlaslog-backup-{{grpnn}}/restic` | restic + SSE-S3 |

« 2 supports » = SSD interne du PC (copie 1) et disque externe (copie 2) ; « 1 hors site » = S3.

### 1. Disque de la copie 2

VMware (PC de Zakaria) : `atl-db → Settings → Add → Hard Disk → 8 Go`, **emplacement du fichier `.vmdk` sur le disque externe** (ex. `E:\ZALS-backup\atl-db-backup.vmdk`).

```bash
# [atl-db] root
lsblk                                          # nouveau disque, ex. /dev/sdc ⚠
mkfs.ext4 -L backup /dev/sdc && mkdir -p /srv/backup
echo "LABEL=backup /srv/backup ext4 defaults,nodev,nosuid,noexec,nofail 0 2" >> /etc/fstab
mount /srv/backup
```

### 2. restic et secrets

```bash
# [atl-db] root
apt install -y restic
install -d -m 700 /etc/restic
openssl rand -base64 32 > /etc/restic/password        # copier aussi dans <VAULT:backup/restic-password>
chmod 600 /etc/restic/password
cat > /etc/restic/env <<'EOF'
RESTIC_PASSWORD_FILE=/etc/restic/password
AWS_ACCESS_KEY_ID=<VAULT:aws/svc-backup-key-id>
AWS_SECRET_ACCESS_KEY=<VAULT:aws/svc-backup-secret>
AWS_DEFAULT_REGION=eu-west-3
REPO_LOCAL=/srv/backup/restic
REPO_S3=s3:https://s3.eu-west-3.amazonaws.com/atlaslog-backup-{{grpnn}}/restic
EOF
chmod 600 /etc/restic/env
set -a ; . /etc/restic/env ; set +a
restic -r "$REPO_LOCAL" init
restic -r "$REPO_S3" init
```

> [!warning] Sans le mot de passe restic, les sauvegardes sont perdues
> Vérifier qu'il est dans le coffre **avant** de continuer.

### 3. Script et planification

`/usr/local/sbin/zals-backup.sh` (version dépôt : `data/backup/zals-backup.sh`) :

```bash
#!/usr/bin/env bash
# ZALS — sauvegarde 3-2-1 de la base atlasapp (P3-S3)
set -euo pipefail
set -a ; . /etc/restic/env ; set +a
STAMP=$(date +%Y%m%d-%H%M%S)
DUMP_DIR=/var/lib/postgresql/dumps           # sur le volume LUKS
install -d -o postgres -g postgres -m 700 "$DUMP_DIR"

# 1. Export cohérent de la base (format custom, compressé)
sudo -u postgres pg_dump -Fc -d atlasapp -f "$DUMP_DIR/atlasapp-$STAMP.dump"
sha256sum "$DUMP_DIR/atlasapp-$STAMP.dump" > "$DUMP_DIR/atlasapp-$STAMP.sha256"

# 2. Copie 2 (support local distinct) puis copie 3 (hors site)
for REPO in "$REPO_LOCAL" "$REPO_S3"; do
  restic -r "$REPO" backup "$DUMP_DIR" --tag atlasapp --host atl-db-{{GRPnn}}
  restic -r "$REPO" forget --tag atlasapp --keep-daily 7 --keep-weekly 4 --prune
  restic -r "$REPO" check
done

# 3. Ne garder que 3 exports en clair sur le volume LUKS
ls -1t "$DUMP_DIR"/atlasapp-*.dump | tail -n +4 | xargs -r rm -f
logger -t zals-backup "Sauvegarde $STAMP terminee (local + S3)"
```

```bash
chmod 700 /usr/local/sbin/zals-backup.sh
cat > /etc/systemd/system/zals-backup.service <<'EOF'
[Unit]
Description=ZALS - sauvegarde 3-2-1 atlasapp
After=network-online.target postgresql.service
[Service]
Type=oneshot
ExecStart=/usr/local/sbin/zals-backup.sh
EOF
cat > /etc/systemd/system/zals-backup.timer <<'EOF'
[Unit]
Description=ZALS - sauvegarde quotidienne
[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true
RandomizedDelaySec=10m
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload && systemctl enable --now zals-backup.timer
systemctl start zals-backup.service && journalctl -u zals-backup.service --no-pager | tail -20
systemctl list-timers zals-backup.timer
```

**Explication** : `Persistent=true` rattrape la sauvegarde manquée si la VM était éteinte à 2 h 30 (cas fréquent sur un PC personnel).

### 4. Test de restauration complète (preuve exigée)

```bash
# [atl-db] root — restaurer depuis S3 (le cas le plus exigeant : site principal perdu)
set -a ; . /etc/restic/env ; set +a
restic -r "$REPO_S3" snapshots
rm -rf /var/lib/postgresql/restore-test && mkdir -p /var/lib/postgresql/restore-test
restic -r "$REPO_S3" restore latest --target /var/lib/postgresql/restore-test
F=$(ls -1t /var/lib/postgresql/restore-test/var/lib/postgresql/dumps/*.dump | head -1)
ORIG=$(cut -d' ' -f1 "${F%.dump}.sha256") ; NEW=$(sha256sum "$F" | cut -d' ' -f1)
[ "$ORIG" = "$NEW" ] && echo "Empreinte SHA-256 identique : $NEW" || echo "ERREUR : empreinte différente"
chown -R postgres: /var/lib/postgresql/restore-test
sudo -u postgres dropdb --if-exists atlasapp_restore
sudo -u postgres createdb atlasapp_restore
sudo -u postgres pg_restore -d atlasapp_restore "$F"
# Comparaison base d'origine / base restaurée
for DB in atlasapp atlasapp_restore; do
  sudo -u postgres psql -At "$DB" -c "SELECT '$DB', (SELECT count(*) FROM customer), (SELECT count(*) FROM app_user),
    (SELECT md5(string_agg(customer::text, '' ORDER BY id)) FROM customer);"
done
#   attendu : mêmes nombres de lignes et même empreinte md5 sur les deux lignes
```

Pour une restauration **de bout en bout**, faire pointer temporairement l'application sur `atlasapp_restore` (`DB_NAME` dans `/etc/atlasapp/env`, droits `GRANT` identiques) et afficher la liste des clients ; revenir ensuite sur `atlasapp`.

> [!example] 📸 CAPTURE `P3-S3-01` — Script et planification
> **Quoi :** `systemctl list-timers zals-backup.timer` et le journal d'une exécution réussie (local + S3 + check).
> **Fichier :** `evidence/P3/P3-S3-01_atl-db-{{GRPnn}}_AAAAMMJJ_zakaria.png`

> [!example] 📸 CAPTURE `P3-S3-02` — Trois copies, deux supports, un hors site
> **Quoi :** `restic snapshots` sur les deux dépôts ; `lsblk` montrant `/srv/backup` ; console S3 du bucket `atlaslog-backup-{{grpnn}}` avec le dossier `restic/`.
> **Fichier :** `evidence/P3/P3-S3-02_atl-db-{{GRPnn}}_AAAAMMJJ_zakaria.png` + capture console AWS (Anouar)

> [!example] 📸 CAPTURE `P3-S3-03` — Base restaurée (preuve exigée)
> **Quoi :** sortie de la comparaison (mêmes comptes, même md5) **et** l'application affichant les clients depuis `atlasapp_restore`.
> **Fichier :** `evidence/P3/P3-S3-03_atl-db-{{GRPnn}}_AAAAMMJJ_zakaria.png`

> [!success] 💾 COMMIT
> **Branche :** `feat/zakaria/p3-s3-backup` · **Fichiers :** `data/backup/zals-backup.sh`, `data/backup/zals-backup.service`, `data/backup/zals-backup.timer`, `data/backup/restic.env.example`, `data/backup/procedure-restauration.md`, preuves · **Message :** `feat(p3-s3): sauvegarde 3-2-1 restic (local + S3) et restauration testee`

---

## ✅ Checklist de sortie de P3 (J4)

- [ ] LUKS2 : `lsblk`, `luksDump`, 2 keyslots, en-tête sauvegardé hors VM, volume illisible fermé
- [ ] Procédure de déchiffrement au démarrage écrite et testée
- [ ] bcrypt coût 12 : 0 hachage non conforme ; contrainte `CHECK` active
- [ ] Sauvegarde automatique : 3 copies, 2 supports, 1 hors site ; `restic check` OK
- [ ] Restauration complète depuis S3 : mêmes comptes et même empreinte
- [ ] Aucun secret dans le dépôt (gitleaks)

Signature du relecteur : ______________ Date : ______
