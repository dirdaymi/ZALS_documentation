---
titre: Bonus (toutes parties + volets A et B)
jalon: J7
exigences: P1-B1, P2-B1, P3-B1, P4-B1, P5-B1, P6-B1, Bonus A, Bonus B
tags: [zals, playbook, bonus]
---

# Bonus

> [!danger] ⛔ NE PAS COMMENCER AVANT
> Tous les socles **et** tous les challenges validés. Les bonus valent au maximum 5 % de la note (CdC §13) : n'en démarrer un que s'il reste du temps **et** qu'il peut être terminé et prouvé.

## Ordre de réalisation (du plus rentable au plus long)

| # | Bonus | Exigence | Responsable | Relecteur | Durée estimée |
|---|---|---|---|---|---|
| B1 | Budget + SCP | P6-B1 | Anouar | Soufiane | 2 h |
| B2 | FGPP admins + alerte compte privilégié | P5-B1 | Soufiane (+ Louki pour Wazuh) | Louki | 3 h |
| B3 | TOTP SSH + durcissement Windows | P2-B1 | Louki (TOTP) + Soufiane (Windows) | Zakaria | 4 h |
| B4 | OCSP stapling + rotation des clés WireGuard | P1-B1 | Anouar (OCSP) + Louki (WireGuard) | Zakaria | 4 h |
| B5 | Sauvegarde chiffrée immuable | P3-B1 | Zakaria + Anouar | Louki | 3 h |
| B6 | Chiffrement des VM sensibles + type 1 / type 2 | P4-B1 | chaque membre | Anouar | 2 h |
| B7 | Bonus A : K3s durci | Bonus A | Anouar (+ Zakaria pour l'image) | Louki | 1 à 2 jours |
| **B8** | **Bonus B : réponse à incident + Volatility (en dernier)** | Bonus B | Anouar + Louki + Soufiane | Zakaria | 1 jour |

---

## B1 — Budget, alerte de facturation et SCP (P6-B1)

### Budget (déjà créé en P6-00 : le tester)

```bash
# [AWS CloudShell]
aws budgets describe-budgets --account-id $ACC --query 'Budgets[].{Nom:BudgetName,Limite:BudgetLimit.Amount}'
```

Test : abaisser temporairement le seuil d'alerte à un montant déjà atteint (ex. 0,01 USD, alerte sur le coût **prévisionnel** ou **réel**) → e-mail reçu → remettre le seuil.

### SCP ⚠

Une SCP ne s'applique **pas** au compte de gestion d'une organisation. Il faut donc : créer l'organisation (`aws organizations create-organization`), créer un **compte membre** `atlaslog-workload-{{grpnn}}`, et y attacher la SCP. ⚠ À VÉRIFIER : disponibilité d'AWS Organizations sur un compte en « Free Plan ».

`cloud/scp/deny-cloudtrail-stop-and-regions.json` :

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Sid": "ProtegerCloudTrail", "Effect": "Deny",
      "Action": ["cloudtrail:StopLogging","cloudtrail:DeleteTrail","cloudtrail:UpdateTrail"], "Resource": "*" },
    { "Sid": "RegionsAutorisees", "Effect": "Deny", "NotAction": ["iam:*","organizations:*","sts:*","support:*","budgets:*"],
      "Resource": "*", "Condition": {"StringNotEquals": {"aws:RequestedRegion": ["eu-west-3"]}} }
  ]
}
```

Test dans le compte membre : `aws ec2 describe-instances --region us-east-1` → `AccessDenied … with an explicit deny in a service control policy`.

> [!example] 📸 CAPTURE `P6-B1-01` / `P6-B1-02` — Alerte de budget reçue ; refus par la SCP

---

## B2 — FGPP pour les administrateurs et alerte sur compte privilégié (P5-B1)

```powershell
# [atl-dc]
New-ADFineGrainedPasswordPolicy -Name "FGPP-Admins-ZALS" -Precedence 10 `
  -MinPasswordLength 16 -PasswordHistoryCount 24 -MaxPasswordAge "60.00:00:00" -MinPasswordAge "1.00:00:00" `
  -ComplexityEnabled $true -ReversibleEncryptionEnabled $false `
  -LockoutThreshold 3 -LockoutDuration "00:30:00" -LockoutObservationWindow "00:30:00"
Add-ADFineGrainedPasswordPolicySubject "FGPP-Admins-ZALS" -Subjects "GG-T0-AdminsDomaine","GG-T1-AdminsServeurs"
Get-ADUserResultantPasswordPolicy adm.soufiane.{{nom}}         # attendu : FGPP-Admins-ZALS
Get-ADUserResultantPasswordPolicy soufiane.{{nom}}             # attendu : vide (politique du domaine)
```

**Alerte** : audit « Gestion des groupes de sécurité » activé (fait en P5-S4b), puis règle Wazuh (Louki) dans `local_rules.xml` :

```xml
<group name="local,windows,zals,">
  <!-- ZALS-B2 : ajout d'un membre à un groupe privilégié (événements 4728/4732/4756) -->
  <rule id="100300" level="13">
    <if_group>windows</if_group>
    <field name="win.system.eventID">^4728$|^4732$|^4756$</field>
    <field name="win.eventdata.targetUserName">(?i)^(Domain Admins|Enterprise Admins|Schema Admins|Administrators|GG-T0-AdminsDomaine)$</field>
    <description>ZALS-B2 : $(win.eventdata.memberName) ajouté au groupe privilégié $(win.eventdata.targetUserName)</description>
    <mitre><id>T1098</id></mitre>
  </rule>
</group>
```

⚠ À valider avec `wazuh-logtest` (noms de champs selon la version du décodeur Windows).

Test : `New-ADUser test.priv … ; Add-ADGroupMember "Domain Admins" test.priv` → alerte 100300 → `Remove-ADUser test.priv`.

> [!example] 📸 CAPTURE `P5-B1-01` / `P5-B1-02` — FGPP résultante ; alerte Wazuh déclenchée

---

## B3 — TOTP sur SSH et durcissement Windows (P2-B1)

### TOTP sur SSH (toutes les VM Linux)

```bash
# [VM Linux] root
apt install -y libpam-google-authenticator
```

`/etc/pam.d/sshd` : commenter `@include common-auth` et ajouter en tête :

```text
auth required pam_google_authenticator.so
```

`/etc/ssh/sshd_config.d/99-zals.conf` : remplacer

```sshd
KbdInteractiveAuthentication yes
AuthenticationMethods publickey,keyboard-interactive
```

Chaque membre, **dans sa session** sur chaque VM :

```bash
google-authenticator -t -d -f -r 3 -R 30 -w 3
#   scanner le QR code avec l'application TOTP ; codes de secours → <VAULT:ssh/totp-<prenom>-<vm>>
```

```bash
sshd -t && systemctl restart ssh      # garder une session ouverte pendant le test !
```

Test depuis atl-admin : la connexion demande la phrase de la clé **puis** « Verification code » ; un code faux → refus.

> [!warning] Le fichier `~/.google_authenticator` est un secret : jamais dans le dépôt.

### Durcissement Windows (DC)

| Mesure | Mise en œuvre | Justification |
|---|---|---|
| Windows LAPS (intégré à Windows Server 2022 avec les mises à jour d'avril 2023) | `Update-LapsADSchema` ; GPO `Configuration ordinateur → Modèles d'administration → Système → LAPS` : sauvegarder le mot de passe DSRM dans AD ⚠ | mot de passe DSRM du DC géré et tourné |
| UAC renforcé | GPO Options de sécurité : « Contrôle de compte d'utilisateur : comportement de l'invite d'élévation pour les administrateurs » = « Demander des informations d'identification sur le bureau sécurisé » | limite les élévations silencieuses |
| Microsoft Defender actif + protection contre les falsifications | `Get-MpComputerStatus` | antivirus |
| Spooler désactivé, SMBv1 désactivé | fait en P5 | surface réduite |
| Journalisation PowerShell (Script Block Logging) | GPO `Modèles d'administration → Composants Windows → Windows PowerShell` | traçabilité (et SIEM) |
| Pare-feu Windows restreint | fait en P1-S5 | |

> [!example] 📸 CAPTURE `P2-B1-01` à `P2-B1-03` — Connexion SSH avec TOTP ; GPO UAC ; LAPS

---

## B4 — OCSP stapling et rotation des clés WireGuard (P1-B1)

### OCSP stapling compatible avec une AC hors ligne

Comme l'AC émettrice n'a pas de réseau, la réponse OCSP est **pré-signée** sur `atl-ica` puis fournie à nginx (`ssl_stapling_file`). Elle est renouvelée chaque semaine (validité 7 jours).

```bash
# [atl-ica] root, dans /root/pki/issuing
openssl ocsp -issuer certs/issuing.cert.pem -cert certs/atl-web.cert.pem -no_nonce -reqout /tmp/web.ocsp-req.der
openssl ocsp -index index.txt -CA certs/issuing.cert.pem -rsigner certs/issuing.cert.pem \
  -rkey private/issuing.key.pem -reqin /tmp/web.ocsp-req.der -respout /mnt/usb/atl-web.ocsp.der -ndays 7
openssl ocsp -respin /mnt/usb/atl-web.ocsp.der -resp_text -noverify | egrep "Cert Status|Next Update"
```

```nginx
# [atl-web] /etc/nginx/sites-available/atlaslog.conf, bloc 8443
ssl_stapling        on;
ssl_stapling_verify on;
ssl_stapling_file   /etc/nginx/tls/atl-web.ocsp.der;
ssl_trusted_certificate /etc/nginx/tls/ca-chain.cert.pem;
```

```bash
# [atl-cli] — preuve exigée
openssl s_client -connect www.{{grpnn}}.atlaslog.local:443 -status -servername www.{{grpnn}}.atlaslog.local </dev/null 2>/dev/null \
  | sed -n '/OCSP response:/,/====/p' | egrep "OCSP Response Status|Cert Status|Next Update"
#   attendu : successful ; Cert Status: good
```

### Rotation documentée des clés WireGuard (exemple : atl-web)

Une même adresse ne peut être déclarée que sur un seul peer d'une instance : la rotation provoque une courte coupure, mesurée et datée.

| Étape | Où | Commande / action | Heure |
|---|---|---|---|
| 1 | atl-web | `wg genkey \| tee /etc/wireguard/private-v2.key \| wg pubkey > /etc/wireguard/public-v2.key` | |
| 2 | OPNsense | peer `atl-web` : remplacer la clé publique par `public-v2.key`, Apply | |
| 3 | atl-web | remplacer `PrivateKey` dans `wg0.conf` ; `systemctl restart wg-quick@wg0` | |
| 4 | atl-web | `wg show` : nouveau handshake, nouvelle clé publique | |
| 5 | atl-web | `shred -u /etc/wireguard/private.key` ; renommer les fichiers `-v2` | |
| 6 | dépôt | mettre à jour `inventory/wireguard-public-keys.md` | |

Journal `network/wireguard/rotation-log.md` : date, heure de chaque étape, durée de coupure, ancienne et nouvelle empreinte de clé publique, opérateur, relecteur.

> [!example] 📸 CAPTURE `P1-B1-01` / `P1-B1-02` — `s_client -status` ; `wg show` avant / après rotation

---

## B5 — Sauvegarde chiffrée et immuable (P3-B1)

Bucket S3 **avec verrouillage d'objets** (Object Lock), qui ne peut être activé qu'à la création :

```bash
# [AWS CloudShell]
BI=atlaslog-immutable-$G
aws s3api create-bucket --bucket $BI --region $R --create-bucket-configuration LocationConstraint=$R --object-lock-enabled-for-bucket
aws s3api put-object-lock-configuration --bucket $BI --object-lock-configuration \
  '{"ObjectLockEnabled":"Enabled","Rule":{"DefaultRetention":{"Mode":"GOVERNANCE","Days":7}}}'
# + Block Public Access, chiffrement, politique (comme P6-S1a)
# droits de svc-backup étendus à ce bucket : PutObject/GetObject/ListBucket, SANS s3:DeleteObjectVersion ni s3:BypassGovernanceRetention
```

Côté atl-db : 3e dépôt restic `s3:https://s3.eu-west-3.amazonaws.com/$BI/restic`, alimenté par le script de sauvegarde **sans** l'étape `forget --prune` pour ce dépôt.

**Test (preuve exigée)** :

```bash
# [atl-db] — avec les identifiants de svc-backup
aws s3api list-object-versions --bucket atlaslog-immutable-{{grpnn}} --prefix restic/ --max-items 1 --query 'Versions[0].[Key,VersionId]'
aws s3api delete-object --bucket atlaslog-immutable-{{grpnn}} --key <Key> --version-id <VersionId>
#   attendu : AccessDenied (rétention active + droits absents)
```

> [!note] Mode GOVERNANCE plutôt que COMPLIANCE
> En GOVERNANCE, un administrateur (avec MFA et le droit de contournement) pourra vider le bucket à la fin du projet. En COMPLIANCE, personne ne le pourrait avant l'expiration.

> [!example] 📸 CAPTURE `P3-B1-01` — Configuration Object Lock et suppression refusée

---

## B6 — Chiffrement des VM sensibles et choix d'hyperviseur (P4-B1)

1. Éteindre la VM (`atl-dc`, `atl-db`, `atl-rca`, `atl-ica`, `atl-siem`).
2. `VM → Settings → Options → Access Control → Encrypt…` : mot de passe → `<VAULT:vmware/<vm>>`.
3. Vérifier : ouvrir le `.vmx` dans un éditeur → lignes `encryption.keySafe` / `encryption.data` ; un `.vmdk` copié est illisible sans le mot de passe.

> [!warning] Effet sur Volatility
> Une VM chiffrée a un fichier `.vmem` chiffré : faire C12 et B8 **avant** de chiffrer le DC, ou déchiffrer temporairement.

**Paragraphe de justification type 1 / type 2** (à inclure dans le rapport) : un hyperviseur de type 1 (ESXi, Proxmox, Hyper-V Server) s'exécute directement sur le matériel, avec une surface d'attaque réduite et une isolation plus forte ; il exige une machine dédiée. Un hyperviseur de type 2 (VMware Workstation) s'exécute sur le système de l'hôte : toute compromission du PC personnel compromet les VM. AtlasLog, dans ce projet, n'a que des PC personnels : le type 2 est imposé par les moyens ; le risque est réduit par le chiffrement des VM sensibles, les comptes hôtes protégés et l'absence de dossiers partagés.

> [!example] 📸 CAPTURE `P4-B1-01` — Options « Access Control » d'une VM chiffrée ; extrait du `.vmx`

---

## B7 — Bonus A : K3s durci

| | |
|---|---|
| **VM** | `atl-k3s-{{GRPnn}}`, PC d'Anouar, zone APP, 10.100.0.130 (instance `wg-app`, port 51824) |
| **Prérequis** | instance `wg-app` + interface `WG_APP` + règles F26/F27 dans OPNsense ; certificat `atl-k3s` émis par la PKI |

### 1. Installation

```bash
# [atl-k3s-{{GRPnn}}] root — tunnel wg-app actif, sysctl ip_forward=1 (voir P2)
curl -sfL https://get.k3s.io | INSTALL_K3S_EXEC="--secrets-encryption --write-kubeconfig-mode 600 --disable servicelb" sh -
kubectl get nodes -o wide
k3s secrets-encrypt status          # Encryption Status: Enabled
```

### 2. Image de l'application (Zakaria)

`web/app/Dockerfile` :

```dockerfile
FROM python:3.12-slim
RUN useradd --uid 10001 --no-create-home appuser
WORKDIR /app
COPY requirements.txt app.py ./
RUN pip install --no-cache-dir -r requirements.txt
USER 10001
EXPOSE 5000
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "app:app"]
```

Construction sur le PC d'Anouar (Docker), export et import dans K3s :

```bash
docker build -t atlasapp:1.0 web/app/ && docker save atlasapp:1.0 -o atlasapp.tar
# copier sur atl-k3s puis :
k3s ctr images import atlasapp.tar
```

### 3. Manifestes (`k3s/`)

```yaml
# k3s/00-namespace.yaml — Pod Security Admission au niveau "restricted"
apiVersion: v1
kind: Namespace
metadata:
  name: atlasapp
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/audit: restricted
---
# k3s/10-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: atlasapp, namespace: atlasapp }
spec:
  replicas: 1
  selector: { matchLabels: { app: atlasapp } }
  template:
    metadata: { labels: { app: atlasapp } }
    spec:
      automountServiceAccountToken: false
      securityContext: { runAsNonRoot: true, runAsUser: 10001, seccompProfile: { type: RuntimeDefault } }
      containers:
        - name: app
          image: atlasapp:1.0
          imagePullPolicy: Never
          ports: [{ containerPort: 5000 }]
          envFrom: [{ secretRef: { name: atlasapp-db } }]
          env:
            - { name: CREDENTIALS_DIRECTORY, value: /run/credentials }   # même mécanisme que systemd-creds (C10)
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
          volumeMounts:
            - { name: tmp, mountPath: /tmp }          # Gunicorn a besoin d'un /tmp inscriptible
            - { name: cred, mountPath: /run/credentials, readOnly: true }
          resources:
            requests: { cpu: 50m, memory: 128Mi }
            limits:   { cpu: 500m, memory: 256Mi }
      volumes:
        - { name: tmp, emptyDir: { medium: Memory, sizeLimit: 64Mi } }
        - { name: cred, secret: { secretName: atlasapp-cred, defaultMode: 0400 } }
---
# k3s/20-service.yaml — exposé sur le nœud, publié par OPNsense (F27)
apiVersion: v1
kind: Service
metadata: { name: atlasapp, namespace: atlasapp }
spec:
  type: NodePort
  selector: { app: atlasapp }
  ports: [{ port: 5000, targetPort: 5000, nodePort: 30500 }]
---
# k3s/30-networkpolicy.yaml — tout interdit, puis ouvertures minimales
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny, namespace: atlasapp }
spec: { podSelector: {}, policyTypes: [Ingress, Egress] }
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: atlasapp-flux, namespace: atlasapp }
spec:
  podSelector: { matchLabels: { app: atlasapp } }
  policyTypes: [Ingress, Egress]
  ingress:
    - ports: [{ port: 5000, protocol: TCP }]
  egress:
    - to: [{ ipBlock: { cidr: 10.100.0.67/32 } }]           # base de données uniquement
      ports: [{ port: 5432, protocol: TCP }]
    - to: [{ namespaceSelector: {}, podSelector: { matchLabels: { k8s-app: kube-dns } } }]
      ports: [{ port: 53, protocol: UDP }]
```

```bash
kubectl create namespace atlasapp --dry-run=client -o yaml | kubectl apply -f -   # le namespace doit exister avant les secrets
kubectl -n atlasapp create secret generic atlasapp-db \
  --from-literal=DB_HOST=10.100.0.67 --from-literal=DB_NAME=atlasapp --from-literal=DB_USER=svc-web \
  --from-literal=DB_SSLROOTCERT=/etc/ssl/certs/ca-certificates.crt --from-literal=FLASK_SECRET_KEY='<VAULT:web/flask-secret>'
read -rs P && printf '%s' "$P" > /dev/shm/db_password && unset P      # coller <VAULT:db/svc-web>
kubectl -n atlasapp create secret generic atlasapp-cred --from-file=db_password=/dev/shm/db_password && shred -u /dev/shm/db_password
kubectl apply -f k3s/
kubectl -n atlasapp get pods,svc,networkpolicy
```

Publication : OPNsense port forward `WG_EXT 10.100.0.161:8444 → 10.100.0.130:30500` (F27). ⚠ L'application est servie en HTTP dans le cluster : pour un HTTPS de bout en bout, ajouter un Ingress Traefik avec le certificat `atl-k3s` (secret TLS).

**Tests** : ⚠ l'image doit contenir le certificat racine de la PKI (ajouter `COPY root.cert.pem /usr/local/share/ca-certificates/atlaslog-root.crt` puis `RUN update-ca-certificates` dans le Dockerfile, avant `USER`) pour que `verify-full` fonctionne ; `kubectl -n atlasapp exec deploy/atlasapp -- id` (uid 10001) ; un pod de test sans label ne peut joindre ni la base ni Internet ; `curl http://www.{{grpnn}}.atlaslog.local:8444/` depuis atl-cli fonctionne.

> [!example] 📸 CAPTURE `BA-01` à `BA-03` — Objets du namespace ; tests NetworkPolicy ; application publiée

---

## B8 — Bonus B : réponse à incident et forensique (**en dernier**)

> [!info] Pourquoi en dernier
> Ce volet réutilise tout : SIEM, Suricata, journaux OPNsense, Volatility (C12). C'est la synthèse finale de l'infrastructure.

### 1. Scénario simulé (dans le périmètre du groupe)

| Étape | Acteur | Action simulée | Trace attendue |
|---|---|---|---|
| 1 | Attaquant (atl-cli) | scan de la zone exposée | Suricata R1, journal OPNsense |
| 2 | Attaquant | requêtes malveillantes sur le site (sqlmap, traversée) | Suricata R5, R6 ; journaux nginx |
| 3 | Attaquant (identifiants volés de `soufiane.{{nom}}`) | connexion RDP au DC depuis atl-admin | événements 4624 (type 10), Wazuh |
| 4 | Attaquant | PowerShell encodé qui crée une tâche planifiée `ZALS-Persist` et tente une connexion vers 10.100.0.162:4444 | 4698, Script Block Logging, OPNsense block F19/F22, Wazuh |
| 5 | Défense | acquisition mémoire du DC (snapshot avec mémoire) | `.vmem` + empreinte |

Commande de l'étape 4 (inoffensive, à exécuter sur le DC) :

```powershell
$c = 'Register-ScheduledTask -TaskName ZALS-Persist -Action (New-ScheduledTaskAction -Execute notepad.exe) -Trigger (New-ScheduledTaskTrigger -AtLogOn) -Force; try { (New-Object Net.Sockets.TcpClient).Connect("10.100.0.162",4444) } catch {}; Start-Sleep 3600'
powershell.exe -NoProfile -EncodedCommand ([Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($c)))
```

### 2. Analyse

```bash
# [PC Anouar] — Volatility 3 (installé en C12)
$V -f <dump>.vmem windows.pstree
$V -f <dump>.vmem windows.cmdline | grep -i "EncodedCommand"
$V -f <dump>.vmem windows.netscan | grep 4444
$V -f <dump>.vmem windows.malfind | head -50
# décoder la commande encodée retrouvée
echo '<base64>' | base64 -d | iconv -f UTF-16LE -t UTF-8
```

Croiser avec : alertes Wazuh (export CSV), journal OPNsense (refus vers 10.100.0.162:4444), alertes Suricata, journal d'événements Windows (`Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4624,4698}`).

### 3. Rapport d'incident (`virtualization/forensics/rapport-incident.md`)

| Section | Contenu |
|---|---|
| Résumé | quoi, quand, impact |
| Chronologie | tableau horodaté (UTC et heure locale) de chaque étape, avec la source de la preuve |
| Indicateurs de compromission | IP 10.100.0.162, port 4444, tâche `ZALS-Persist`, commande encodée (empreinte SHA-256), compte utilisé |
| Constats Volatility | processus, arborescence, ligne de commande décodée, connexion |
| Remédiations | suppression de la tâche, réinitialisation du mot de passe, révocation des sessions, règle Wazuh sur 4698, durcissement RDP |
| Leçons apprises | ce qui a détecté, ce qui a manqué, délais |

Nettoyage : `Unregister-ScheduledTask ZALS-Persist -Confirm:$false`, suppression du snapshot mémoire et effacement sécurisé du dump.

> [!example] 📸 CAPTURE `BB-01` à `BB-05` — Alertes Suricata et Wazuh ; pstree/cmdline ; netscan ; commande décodée ; chronologie

> [!success] 💾 COMMIT
> **Branche :** `docs/anouar/bonus-b-incident` · **Message :** `docs(bonus-b): reponse a incident, chronologie, IoC et analyse Volatility`

---

## ✅ Checklist des bonus revendiqués

Ne cocher (et ne revendiquer dans le rapport) que les bonus **entièrement prouvés**.

- [ ] B1 · [ ] B2 · [ ] B3 · [ ] B4 · [ ] B5 · [ ] B6 · [ ] B7 (Bonus A) · [ ] B8 (Bonus B)
