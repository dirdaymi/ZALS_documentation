---
titre: P6 — Cloud AWS (socle)
jalon: J6 (bucket de sauvegarde dès J4)
exigences: P6-S1, P6-S2, P6-S3
tags: [zals, playbook, p6, socle, aws]
---

# P6 — Cloud AWS (socle)

> [!abstract] Objectif
> Le compte AWS du groupe a un bucket privé chiffré et versionné dont l'accès public échoue, un VPC avec sous-réseaux public et privé sans port d'administration ouvert au monde, et CloudTrail actif avec au moins une alerte déclenchée par un test.

| Étape | Responsable | Relecteur |
|---|---|---|
| Création et sécurisation du compte | Anouar | Soufiane |
| P6-S1 buckets | Anouar | Zakaria |
| P6-S2 VPC | Anouar | Louki |
| P6-S3 CloudTrail et alerte | Anouar | Louki |

> [!important] Où exécuter les commandes ?
> Toutes les commandes `aws` se lancent dans **AWS CloudShell** (bouton `>_` de la console, région `eu-west-3`), ouvert depuis le navigateur de `atl-admin`. CloudShell utilise la session de la personne connectée : **aucune clé d'accès n'est stockée** sur nos VM (exigence P5-C3 / P6-C1).

> [!warning] Coûts
> Le compte est créé avec le « Free Plan » (crédits, durée limitée à 6 mois). **Interdits** : NAT Gateway, instances autres que celles éligibles au Free Tier, KMS avec clés gérées par le client, adresses IP élastiques non attachées. Tout est supprimé à la fin du projet.

Variables utilisées dans CloudShell (à définir au début de chaque session) :

```bash
export G={{grpnn}}                         # ex. grp03
export R=eu-west-3
export ACC=$(aws sts get-caller-identity --query Account --output text)
```

---

## P6-00 — Création et sécurisation du compte (prérequis)

| # | Action | Où |
|---|---|---|
| 1 | Créer le compte avec une adresse e-mail du groupe (`zals.{{grpnn}}@…`), plan **Free** | aws.amazon.com |
| 2 | **MFA sur le compte root** (application TOTP) ; codes → `<VAULT:aws/root-mfa>` | `Compte → Informations d'identification de sécurité` |
| 3 | Vérifier qu'il n'existe **aucune clé d'accès root** | idem |
| 4 | Créer un groupe IAM `grp-admins-{{grpnn}}` avec la politique `AdministratorAccess` **et** une condition MFA (politique ci-dessous) | IAM |
| 5 | Créer l'utilisateur IAM `anouar.{{nom}}` (console uniquement, pas de clé d'accès), MFA obligatoire, membre de `grp-admins-{{grpnn}}` | IAM |
| 6 | Se déconnecter du root ; **ne plus l'utiliser** | — |
| 7 | Créer une alerte budgétaire à 1 USD (aussi comptée en bonus P6-B1) | Billing → Budgets |

Politique « refuser tout sans MFA » attachée au groupe (`cloud/iam/deny-without-mfa.json`) :

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "DenyAllWithoutMFA",
    "Effect": "Deny",
    "NotAction": ["iam:CreateVirtualMFADevice","iam:EnableMFADevice","iam:GetUser","iam:ListMFADevices","iam:ListVirtualMFADevices","iam:ResyncMFADevice","sts:GetSessionToken"],
    "Resource": "*",
    "Condition": {"BoolIfExists": {"aws:MultiFactorAuthPresent": "false"}}
  }]
}
```

> [!example] 📸 CAPTURE `P6-00-01` — Compte sécurisé
> **Quoi :** tableau de bord IAM (« MFA root : oui », aucune clé root), utilisateur `anouar.{{nom}}` avec MFA.
> **Fichier :** `evidence/P6/P6-00-01_console-aws_AAAAMMJJ_anouar.png`

---

## P6-S1 — Bucket privé chiffré et versionné

### P6-S1a — Bucket des documents

```bash
# [AWS CloudShell] connecté en anouar.{{nom}} (MFA)
B=atlaslog-docs-$G
aws s3api create-bucket --bucket $B --region $R --create-bucket-configuration LocationConstraint=$R
aws s3api put-public-access-block --bucket $B --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-encryption --bucket $B --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"},"BucketKeyEnabled":true}]}'
aws s3api put-bucket-versioning --bucket $B --versioning-configuration Status=Enabled
aws s3api put-bucket-ownership-controls --bucket $B \
  --ownership-controls 'Rules=[{ObjectOwnership=BucketOwnerEnforced}]'
aws s3api put-bucket-tagging --bucket $B --tagging "TagSet=[{Key=projet,Value=atlaslog},{Key=groupe,Value=$G}]"
```

Politique de bucket restrictive (`cloud/s3/policy-docs.json`) : refuse tout accès non chiffré (HTTP) et tout principal extérieur au compte :

```bash
cat > /tmp/policy-docs.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    { "Sid": "DenyInsecureTransport", "Effect": "Deny", "Principal": "*", "Action": "s3:*",
      "Resource": ["arn:aws:s3:::$B","arn:aws:s3:::$B/*"],
      "Condition": {"Bool": {"aws:SecureTransport": "false"}} },
    { "Sid": "DenyOutsideAccount", "Effect": "Deny", "Principal": "*", "Action": "s3:*",
      "Resource": ["arn:aws:s3:::$B","arn:aws:s3:::$B/*"],
      "Condition": {"StringNotEquals": {"aws:PrincipalAccount": "$ACC"}} }
  ]
}
EOF
aws s3api put-bucket-policy --bucket $B --policy file:///tmp/policy-docs.json
echo "Document fictif AtlasLog $G" > /tmp/doc-test.txt && aws s3 cp /tmp/doc-test.txt s3://$B/archives/doc-test.txt
```

**Vérification de la configuration**

```bash
aws s3api get-public-access-block --bucket $B
aws s3api get-bucket-encryption   --bucket $B
aws s3api get-bucket-versioning   --bucket $B
aws s3api get-bucket-policy       --bucket $B --query Policy --output text | python3 -m json.tool
```

**Tests d'accès public (preuve exigée : « une tentative d'accès public échoue »)**

```bash
# [AWS CloudShell] requête ANONYME (sans signature)
aws s3api get-object --bucket $B --key archives/doc-test.txt /tmp/x --no-sign-request
#   attendu : An error occurred (AccessDenied)
aws s3 ls s3://$B --no-sign-request
#   attendu : AccessDenied
# tentative de rendre l'objet public
aws s3api put-object-acl --bucket $B --key archives/doc-test.txt --acl public-read
#   attendu : AccessControlListNotSupported (ACL désactivées)
# tentative de politique publique
aws s3api put-bucket-policy --bucket $B --policy '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":"*","Action":"s3:GetObject","Resource":"arn:aws:s3:::'$B'/*"}]}'
#   attendu : AccessDenied (Block Public Access)
```

```bash
# [atl-cli-{{GRPnn}}] — même test depuis « Internet » sans aucun identifiant
curl -s https://atlaslog-docs-{{grpnn}}.s3.eu-west-3.amazonaws.com/archives/doc-test.txt
#   attendu : <Code>AccessDenied</Code>
```

> [!note] atl-cli et Internet
> atl-cli n'a pas d'accès Internet via OPNsense (zone EXT). Pour ce test seulement, le lancer depuis le PC d'Anouar ou ajouter une règle WG_EXT temporaire vers `FQDN_S3` (puis la retirer). La version CloudShell `--no-sign-request` suffit comme preuve.

> [!example] 📸 CAPTURE `P6-S1-01` — Configuration du bucket (preuve exigée)
> **Quoi :** les 4 `get-*` (BPA, chiffrement, versioning, politique).
> **Fichier :** `evidence/P6/P6-S1-01_cloudshell_AAAAMMJJ_anouar.png`

> [!example] 📸 CAPTURE `P6-S1-02` — Accès public refusé (preuve exigée)
> **Quoi :** les 4 refus.
> **Fichier :** `evidence/P6/P6-S1-02_cloudshell_AAAAMMJJ_anouar.png`

### P6-S1b — Bucket de sauvegarde et identité svc-backup

> [!important] À faire dès J4 : Zakaria en a besoin pour P3-S3.

```bash
# [AWS CloudShell]
B2=atlaslog-backup-$G
# mêmes commandes que P6-S1a (create-bucket, public-access-block, encryption, versioning, ownership, tagging, politique) avec B=$B2

# identité technique de la sauvegarde : moindre privilège sur ce seul bucket
cat > /tmp/policy-backup.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    { "Sid": "ListBucket", "Effect": "Allow", "Action": ["s3:ListBucket","s3:GetBucketLocation"],
      "Resource": "arn:aws:s3:::$B2" },
    { "Sid": "ReadWriteRestic", "Effect": "Allow", "Action": ["s3:GetObject","s3:PutObject","s3:DeleteObject"],
      "Resource": "arn:aws:s3:::$B2/restic/*" }
  ]
}
EOF
aws iam create-user --user-name svc-backup-$G --tags Key=usage,Value=restic-atl-db
aws iam put-user-policy --user-name svc-backup-$G --policy-name restic-$G --policy-document file:///tmp/policy-backup.json
aws iam create-access-key --user-name svc-backup-$G
#   → AccessKeyId et SecretAccessKey : copier IMMÉDIATEMENT dans <VAULT:aws/svc-backup-*>, transmettre à Zakaria par le coffre
```

> [!warning] Clé longue durée assumée
> `svc-backup` est la seule identité avec une clé d'accès (machine sans console). Mesures : droits limités au préfixe `restic/` d'un seul bucket, clé stockée en `chmod 600` sur atl-db (hors dépôt), rotation documentée. Prowler la signalera : justifier dans le rapport ou la remplacer par IAM Roles Anywhere adossé à notre PKI (piste d'amélioration).

---

## P6-S2 — VPC avec sous-réseaux public et privé

```bash
# [AWS CloudShell]
VPC=$(aws ec2 create-vpc --cidr-block 10.60.0.0/16 \
  --tag-specifications "ResourceType=vpc,Tags=[{Key=Name,Value=vpc-atlaslog-$G}]" --query Vpc.VpcId --output text)
aws ec2 modify-vpc-attribute --vpc-id $VPC --enable-dns-hostnames

PUB=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.60.1.0/24 --availability-zone ${R}a \
  --tag-specifications "ResourceType=subnet,Tags=[{Key=Name,Value=snet-public-$G}]" --query Subnet.SubnetId --output text)
PRIV=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.60.11.0/24 --availability-zone ${R}a \
  --tag-specifications "ResourceType=subnet,Tags=[{Key=Name,Value=snet-private-$G}]" --query Subnet.SubnetId --output text)

IGW=$(aws ec2 create-internet-gateway \
  --tag-specifications "ResourceType=internet-gateway,Tags=[{Key=Name,Value=igw-atlaslog-$G}]" --query InternetGateway.InternetGatewayId --output text)
aws ec2 attach-internet-gateway --vpc-id $VPC --internet-gateway-id $IGW

RTPUB=$(aws ec2 create-route-table --vpc-id $VPC \
  --tag-specifications "ResourceType=route-table,Tags=[{Key=Name,Value=rt-public-$G}]" --query RouteTable.RouteTableId --output text)
aws ec2 create-route --route-table-id $RTPUB --destination-cidr-block 0.0.0.0/0 --gateway-id $IGW
aws ec2 associate-route-table --route-table-id $RTPUB --subnet-id $PUB
# le sous-réseau privé reste sur la table principale : AUCUNE route vers Internet (pas de NAT Gateway, payante)

RTPRIV=$(aws ec2 describe-route-tables --filters Name=vpc-id,Values=$VPC Name=association.main,Values=true --query 'RouteTables[0].RouteTableId' --output text)
aws ec2 create-vpc-endpoint --vpc-id $VPC --service-name com.amazonaws.$R.s3 --route-table-ids $RTPRIV   # accès S3 privé, gratuit
```

**Security Groups**

```bash
MYIP=<IP publique de la box de Louki>/32            # nslookup {{DDNS_HUB}}
SGWEB=$(aws ec2 create-security-group --vpc-id $VPC --group-name sg-web-$G \
  --description "Web AtlasLog - HTTPS uniquement" --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $SGWEB --protocol tcp --port 443 --cidr 0.0.0.0/0
SGADM=$(aws ec2 create-security-group --vpc-id $VPC --group-name sg-admin-$G \
  --description "Administration depuis le hub ZALS uniquement" --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $SGADM --protocol tcp --port 22 --cidr $MYIP
SGDB=$(aws ec2 create-security-group --vpc-id $VPC --group-name sg-data-$G \
  --description "Donnees - uniquement depuis sg-web" --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $SGDB --protocol tcp --port 5432 --source-group $SGWEB

# Le Security Group par défaut ne doit rien autoriser (contrôle CIS / Prowler)
SGDEF=$(aws ec2 describe-security-groups --filters Name=vpc-id,Values=$VPC Name=group-name,Values=default --query 'SecurityGroups[0].GroupId' --output text)
aws ec2 revoke-security-group-ingress --group-id $SGDEF --ip-permissions "$(aws ec2 describe-security-groups --group-ids $SGDEF --query 'SecurityGroups[0].IpPermissions')"
aws ec2 revoke-security-group-egress  --group-id $SGDEF --ip-permissions "$(aws ec2 describe-security-groups --group-ids $SGDEF --query 'SecurityGroups[0].IpPermissionsEgress')"
```

**Vérification (preuve exigée : aucun 0.0.0.0/0 sur SSH/RDP)**

```bash
aws ec2 describe-security-groups --filters Name=vpc-id,Values=$VPC \
  --query 'SecurityGroups[].{Nom:GroupName,Entrant:IpPermissions[].{Port:FromPort,Source:IpRanges[].CidrIp,SG:UserIdGroupPairs[].GroupId}}' --output yaml
aws ec2 describe-security-groups --filters Name=vpc-id,Values=$VPC Name=ip-permission.cidr,Values=0.0.0.0/0 \
  Name=ip-permission.from-port,Values=22,3389 --query 'SecurityGroups[].GroupName'
#   attendu : []  (aucun groupe n'ouvre 22 ou 3389 au monde)
aws ec2 describe-subnets --filters Name=vpc-id,Values=$VPC --query 'Subnets[].{Nom:Tags[?Key==`Name`]|[0].Value,CIDR:CidrBlock}' --output table
aws ec2 describe-route-tables --filters Name=vpc-id,Values=$VPC --query 'RouteTables[].{Table:Tags[?Key==`Name`]|[0].Value,Routes:Routes[].DestinationCidrBlock}' --output yaml
```

> [!example] 📸 CAPTURE `P6-S2-01` — Security Groups (preuve exigée)
> **Quoi :** la sortie des deux premières commandes (la seconde renvoie `[]`) + la console « Security Groups » filtrée sur le VPC.
> **Fichier :** `evidence/P6/P6-S2-01_cloudshell_AAAAMMJJ_anouar.png`

> [!example] 📸 CAPTURE `P6-S2-02` — Sous-réseaux et routes
> **Quoi :** sous-réseaux public/privé et tables de routage (seule la publique a `0.0.0.0/0 → igw`).
> **Fichier :** `evidence/P6/P6-S2-02_cloudshell_AAAAMMJJ_anouar.png`

---

## P6-S3 — CloudTrail et alerte testée

### 1. Bucket et trail

```bash
# [AWS CloudShell]
BT=atlaslog-trail-$G
# créer le bucket BT avec les mêmes protections que P6-S1a (sans la règle DenyOutsideAccount, CloudTrail est un service AWS), puis :
cat > /tmp/policy-trail.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    { "Sid": "AWSCloudTrailAclCheck", "Effect": "Allow", "Principal": {"Service": "cloudtrail.amazonaws.com"},
      "Action": "s3:GetBucketAcl", "Resource": "arn:aws:s3:::$BT",
      "Condition": {"StringEquals": {"aws:SourceArn": "arn:aws:cloudtrail:$R:$ACC:trail/trail-atlaslog-$G"}} },
    { "Sid": "AWSCloudTrailWrite", "Effect": "Allow", "Principal": {"Service": "cloudtrail.amazonaws.com"},
      "Action": "s3:PutObject", "Resource": "arn:aws:s3:::$BT/AWSLogs/$ACC/*",
      "Condition": {"StringEquals": {"s3:x-amz-acl": "bucket-owner-full-control",
                                     "aws:SourceArn": "arn:aws:cloudtrail:$R:$ACC:trail/trail-atlaslog-$G"}} },
    { "Sid": "DenyInsecureTransport", "Effect": "Deny", "Principal": "*", "Action": "s3:*",
      "Resource": ["arn:aws:s3:::$BT","arn:aws:s3:::$BT/*"], "Condition": {"Bool": {"aws:SecureTransport": "false"}} }
  ]
}
EOF
aws s3api put-bucket-policy --bucket $BT --policy file:///tmp/policy-trail.json
aws cloudtrail create-trail --name trail-atlaslog-$G --s3-bucket-name $BT \
  --is-multi-region-trail --include-global-service-events --enable-log-file-validation
aws cloudtrail start-logging --name trail-atlaslog-$G
aws cloudtrail get-trail-status --name trail-atlaslog-$G --query '{Actif:IsLogging,Dernier:LatestDeliveryTime}'
aws cloudtrail get-event-selectors --trail-name trail-atlaslog-$G     # ReadWriteType All, IncludeManagementEvents true
```

### 2. Alerte : modification d'un Security Group ou d'une politique de bucket

```bash
# [AWS CloudShell]
TOPIC=$(aws sns create-topic --name alertes-securite-$G --query TopicArn --output text)
aws sns subscribe --topic-arn $TOPIC --protocol email --notification-endpoint <adresse e-mail du groupe>
#   → confirmer l'abonnement dans la boîte mail
aws sns set-topic-attributes --topic-arn $TOPIC --attribute-name Policy --attribute-value '{
 "Version":"2012-10-17","Statement":[{"Sid":"AllowEventBridge","Effect":"Allow",
 "Principal":{"Service":"events.amazonaws.com"},"Action":"sns:Publish","Resource":"'$TOPIC'"}]}'

aws events put-rule --name alerte-sg-bucket-$G --event-pattern '{
  "detail-type": ["AWS API Call via CloudTrail"],
  "source": ["aws.ec2","aws.s3"],
  "detail": { "eventName": ["AuthorizeSecurityGroupIngress","PutBucketPolicy","DeleteBucketPolicy","PutBucketAcl","DeletePublicAccessBlock"] }
}'
aws events put-targets --rule alerte-sg-bucket-$G --targets "Id"="sns","Arn"="$TOPIC"
```

**Test (preuve exigée : alerte déclenchée par un test)**

```bash
# [AWS CloudShell] — action surveillée : ouvrir temporairement un port sur sg-admin
aws ec2 authorize-security-group-ingress --group-id $SGADM --protocol tcp --port 8081 --cidr $MYIP
# attendre 1 à 5 minutes : e-mail reçu « AWS Notification Message » contenant eventName AuthorizeSecurityGroupIngress
aws ec2 revoke-security-group-ingress --group-id $SGADM --protocol tcp --port 8081 --cidr $MYIP
# retrouver l'événement dans CloudTrail
aws cloudtrail lookup-events --lookup-attributes AttributeKey=EventName,AttributeValue=AuthorizeSecurityGroupIngress \
  --max-results 3 --query 'Events[].{Heure:EventTime,Utilisateur:Username,Evenement:EventName}' --output table
```

> [!example] 📸 CAPTURE `P6-S3-01` — Configuration CloudTrail (preuve exigée)
> **Quoi :** `get-trail-status` (IsLogging true), `get-event-selectors`, console CloudTrail (trail multi-régions, validation des fichiers).
> **Fichier :** `evidence/P6/P6-S3-01_cloudshell_AAAAMMJJ_anouar.png`

> [!example] 📸 CAPTURE `P6-S3-02` — Alerte reçue (preuve exigée)
> **Quoi :** la commande de test, l'e-mail reçu (heure visible, adresse masquée), et l'événement dans `lookup-events`.
> **Fichier :** `evidence/P6/P6-S3-02_email_AAAAMMJJ_anouar.png`

> [!success] 💾 COMMIT
> **Branche :** `feat/anouar/p6-cloud-socle`
> **Fichiers :** `cloud/iam/deny-without-mfa.json`, `cloud/s3/policy-docs.json`, `cloud/s3/policy-backup-user.json`, `cloud/s3/policy-trail.json`, `cloud/vpc/create-vpc.sh`, `cloud/cloudtrail/alerte-eventbridge.json`, `cloud/README.md` (identifiants de ressources **sans** numéro de compte complet), preuves
> **Message :** `feat(p6): buckets prives chiffres, VPC public/prive, CloudTrail et alerte testee`
> **Interdit :** numéro de compte, clés d'accès, adresse e-mail personnelle.

---

## ✅ Checklist de sortie de P6 (J6, partie cloud)

- [ ] Root avec MFA, sans clé, non utilisé ; utilisateur nominatif avec MFA
- [ ] Buckets privés, chiffrés, versionnés, politique restrictive ; accès anonyme refusé
- [ ] VPC public/privé ; aucun SG ouvert au monde sur 22/3389 ; SG par défaut vide
- [ ] CloudTrail multi-régions actif ; alerte reçue après un test
- [ ] Budget configuré ; aucune ressource payante

Signature du relecteur : ______________ Date : ______
