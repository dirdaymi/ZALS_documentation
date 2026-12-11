/* ZALS AtlasLog — données de pilotage
   Source: 03-Equipe-et-depot/Taches-par-membre.md + 00-INDEX.md
   Ne pas mettre de secrets ici. */
window.ZALS_DATA = {
  members: [
    { name: "Louki",    color: "#2f6f62", role: "Réseau (OPNsense, WireGuard, NAT, Suricata) et SIEM", pc: "16 Go", vms: ["atl-vpn", "atl-siem", "atl-admin"] },
    { name: "Soufiane", color: "#b86a3a", role: "Identité (AD, GPO, PingCastle, BloodHound, Kerberoasting)", pc: "32 Go", vms: ["atl-dc"] },
    { name: "Zakaria",  color: "#5a6f8f", role: "Web, PostgreSQL, données (LUKS, bcrypt, sauvegardes)", pc: "8 Go", vms: ["atl-web", "atl-db"] },
    { name: "Anouar",   color: "#7a5c86", role: "PKI, tests, Cloud AWS, K3s, Volatility", pc: "32 Go", vms: ["atl-cli", "atl-rca", "atl-ica", "atl-k3s (bonus)"] }
  ],

  phases: [
    { id:"J0", name:"J0 — Préparation", level:"S", goal:"Inventaire, VMware, VM créées, dépôt Git, coffre, écarts envoyés à l'enseignant.", playbook:"P0-Preparation" },
    { id:"J1", name:"J1 — PKI + WireGuard", level:"S", goal:"PKI opérationnelle et tunnels WireGuard entre tous les sites.", playbook:"P1-Reseau-socle §1-6" },
    { id:"J2", name:"J2 — Publication + flux", level:"S", goal:"Suricata, matrice de flux, NAT de publication, segmentation validée.", playbook:"P1-Reseau-socle §7-10, P4" },
    { id:"J3", name:"J3 — Durcissement", level:"S", goal:"Lynis, SSH, services, sudo sur toutes les VM (score ≥ 75).", playbook:"P2-Systemes-socle" },
    { id:"J4", name:"J4 — Données", level:"S", goal:"LUKS, bcrypt, sauvegardes 3-2-1 testées avec restauration.", playbook:"P3-Donnees-socle" },
    { id:"J5", name:"J5 — Virtualisation", level:"S", goal:"Dossier virtualisation, inventaire, politique de snapshots.", playbook:"P4-Virtualisation-socle" },
    { id:"J6", name:"J6 — Identité + Cloud", level:"S", goal:"AD durci, PingCastle avant/après, IAM cloud, VPC, CloudTrail.", playbook:"P5-Identite-socle, P6-Cloud-socle" },
    { id:"J7", name:"J7 — Challenges, bonus, dépôt", level:"C", goal:"Challenges validés, bonus choisis, rapport consolidé, archive déposée.", playbook:"C-Challenges, B-Bonus" }
  ],

  challengeOrder: [
    { id:"C1",  label:"SIEM + corrélation (P1-C1)", who:"Louki" },
    { id:"C2",  label:"3 politiques Zero Trust (P1-C2)", who:"Anouar" },
    { id:"C3",  label:"AppArmor en enforce sur le web (P2-C1)", who:"Zakaria" },
    { id:"C4",  label:"20 contrôles CIS Level 1 (P2-C2)", who:"Zakaria + tous" },
    { id:"C5",  label:"Masquage des données clients (P3-C1)", who:"Zakaria" },
    { id:"C6",  label:"Simulation perte de clé LUKS (P3-C2)", who:"Zakaria" },
    { id:"C7",  label:"Kerberoasting puis remédiation (P5-C1)", who:"Soufiane + Anouar" },
    { id:"C8",  label:"BloodHound avant / après (P5-C2)", who:"Soufiane" },
    { id:"C9",  label:"IAM cloud moindre privilège (P5-C3)", who:"Anouar" },
    { id:"C10", label:"Secrets externalisés (P6-C1)", who:"Zakaria + Anouar" },
    { id:"C11", label:"Prowler avant / après (P6-C2)", who:"Anouar" },
    { id:"C12", label:"Volatility 3 — EN DERNIER (P4-C1)", who:"Anouar" }
  ],

  // status is managed in localStorage; default is derived from dependencies.
  tasks: [
    // ===== LOUKI =====
    { id:"LO-00", who:"Louki", title:"Inventaire PC, VMware, VMnet2", req:"P4-S2, P4-S1", level:"S", phase:"J0", depends:[], hours:2,
      criterion:"VMnet2 sans adaptateur hôte ni DHCP.", proof:"P0-01, P0-02, P0-03", reviewer:"Anouar", playbook:"P0-Preparation" },
    { id:"LO-01", who:"Louki", title:"Installer OPNsense (WAN/LAN, GUI LAN only)", req:"E-01", level:"S", phase:"J1", depends:["LO-00"], hours:4,
      criterion:"GUI https://10.100.0.2 depuis atl-admin seulement ; firmware à jour.", proof:"P1-01-01", reviewer:"Anouar", playbook:"P1-Reseau-socle §1-2" },
    { id:"LO-01b", who:"Louki", title:"Box : CGNAT vérifié, DDNS, réservation, redirection UDP", req:"P1-S3", level:"S", phase:"J0", depends:["LO-01"], hours:2,
      criterion:"nslookup {{DDNS_HUB}} = IP publique ; règle F18.", proof:"P0-06-01, P1-02-01", reviewer:"Zakaria", playbook:"P0-Preparation, P1 §2" },
    { id:"LO-01c", who:"Louki", title:"Installer atl-siem et atl-admin (VMnet2)", req:"—", level:"S", phase:"J0", depends:["LO-01"], hours:3,
      criterion:"Ping 10.100.0.2 depuis les deux VM.", proof:"P0-07-02", reviewer:"Zakaria", playbook:"P0-Preparation" },
    { id:"LO-02", who:"Louki", title:"3 instances WireGuard, interfaces, règles provisoires, peers", req:"P1-S3", level:"S", phase:"J1", depends:["LO-01b"], hours:6,
      criterion:"Handshake des 4 peers ; ping inter-postes ; trafic chiffré (Wireshark).", proof:"P1-S3-01..04", reviewer:"Anouar", playbook:"P1-Reseau-socle §3-4" },
    { id:"LO-02b", who:"Louki", title:"NTP et Unbound (redirection zone AD)", req:"P1-S3", level:"S", phase:"J1", depends:["LO-02","SO-02"], hours:2,
      criterion:"resolvectl query atl-dc… OK depuis atl-web.", proof:"P1-05-01", reviewer:"Zakaria", playbook:"P1-Reseau-socle §5" },
    { id:"LO-03", who:"Louki", title:"NAT de publication 443→8443, 80→8080 sur WG_EXT", req:"A10", level:"S", phase:"J2", depends:["ZA-02","AN-04"], hours:2,
      criterion:"Tests P1-S2 PASS depuis atl-cli.", proof:"P1-08-01, P1-S2-*", reviewer:"Zakaria", playbook:"P1-Reseau-socle §8" },
    { id:"LO-04", who:"Louki", title:"Suricata IDS WG_EXT/WG_DMZ + 6 règles", req:"P1-S4", level:"S", phase:"J2", depends:["LO-03"], hours:8,
      criterion:"6 alertes déclenchées par des tests réels.", proof:"P1-S4-01..07", reviewer:"Soufiane", playbook:"P1-Reseau-socle §9" },
    { id:"LO-05", who:"Louki", title:"Alias + règles par interface (matrice) + export", req:"P1-S5", level:"S", phase:"J2", depends:["LO-03"], hours:6,
      criterion:"flows.sh 100 % PASS ; refus journalisés.", proof:"P1-S5-01, P1-S5-03", reviewer:"Anouar", playbook:"P1-Reseau-socle §10" },
    { id:"LO-06", who:"Louki", title:"Pare-feu local siem et admin", req:"P1-S5", level:"S", phase:"J2", depends:["LO-05"], hours:1,
      criterion:"nft list ruleset conforme.", proof:"P1-S5-02", reviewer:"Zakaria", playbook:"P1-Reseau-socle §10.2" },
    { id:"LO-07", who:"Louki", title:"Test d'isolation PROD → MGMT", req:"P4-S1", level:"S", phase:"J2", depends:["LO-05"], hours:1,
      criterion:"Ping refusé + log.", proof:"P4-S1-01", reviewer:"Soufiane", playbook:"P4-Virtualisation-socle" },
    { id:"LO-08", who:"Louki", title:"Lynis avant/après, SSH, services, sudo : siem et admin", req:"P2-S1..S4", level:"S", phase:"J3", depends:["LO-06"], hours:6,
      criterion:"Lynis ≥ 75 sur les 2 VM.", proof:"P2-*", reviewer:"Zakaria", playbook:"P2-Systemes-socle" },
    { id:"LO-09", who:"Louki", title:"Checklist de durcissement OPNsense", req:"E-13", level:"S", phase:"J3", depends:["LO-05"], hours:1,
      criterion:"7 contrôles cochés.", proof:"capture", reviewer:"Anouar", playbook:"P2-Systemes-socle" },
    { id:"LO-10", who:"Louki", title:"Wazuh, agents, syslog OPNsense, corrélation 100200", req:"P1-C1", level:"C", phase:"J7", depends:["LO-08","SO-03","ZA-03","AN-09"], hours:8,
      criterion:"Alerte 100200 déclenchée (5 échecs SSH puis succès).", proof:"P1-C1-01..03", reviewer:"Zakaria", playbook:"C-Challenges C1" },
    { id:"LO-11", who:"Louki", title:"Bonus : rotation clés WireGuard", req:"P1-B1", level:"B", phase:"J7", depends:["LO-10","C9","C10","C11","AN-16"], hours:2,
      criterion:"Journal de rotation daté.", proof:"P1-B1-02", reviewer:"Zakaria", playbook:"B-Bonus B4" },
    { id:"LO-12", who:"Louki", title:"Bonus : TOTP SSH sur toutes les VM Linux", req:"P2-B1", level:"B", phase:"J7", depends:["LO-10","C9","C10","C11","AN-16"], hours:3,
      criterion:"Connexion exige le code TOTP.", proof:"P2-B1-01", reviewer:"Zakaria", playbook:"B-Bonus B3" },
    { id:"LO-13", who:"Louki", title:"Bonus : règle Wazuh 100300 (compte privilégié)", req:"P5-B1", level:"B", phase:"J7", depends:["LO-10","SO-12"], hours:1,
      criterion:"Alerte déclenchée sur ajout au groupe privilégié.", proof:"P5-B1-02", reviewer:"Soufiane", playbook:"B-Bonus B2" },
    { id:"LO-14", who:"Louki", title:"Rédaction : chapitres réseau du dossier et du rapport", req:"—", level:"S", phase:"J7", depends:["LO-05","LO-04"], hours:4,
      criterion:"Relu par un autre membre.", proof:"—", reviewer:"Anouar", playbook:"Modele-rapport-audit" },

    // ===== SOUFIANE =====
    { id:"SO-00", who:"Soufiane", title:"Inventaire PC, VMware", req:"P4-S2", level:"S", phase:"J0", depends:[], hours:1,
      criterion:"Inventaire matériel et VMware documentés.", proof:"P0-01, P0-02", reviewer:"Anouar", playbook:"P0-Preparation" },
    { id:"SO-01", who:"Soufiane", title:"Installer Windows Server 2022, rôles, WireGuard (kill-switch)", req:"P1-S3", level:"S", phase:"J1", depends:["LO-02","SO-00"], hours:4,
      criterion:"Handshake ; ping 10.100.0.33.", proof:"P1-S3-01 (dc)", reviewer:"Louki", playbook:"P0/P1" },
    { id:"SO-02", who:"Soufiane", title:"Promotion AD, DNS, NTP, enregistrements, DNS sur .34 seulement", req:"—", level:"S", phase:"J1", depends:["SO-01"], hours:3,
      criterion:"nslookup ne renvoie que .34 ; w32tm OK.", proof:"P1-05-01", reviewer:"Zakaria", playbook:"P1-Reseau-socle §5.2" },
    { id:"SO-02b", who:"Soufiane", title:"PingCastle « avant » juste après la promotion", req:"P5-S4", level:"S", phase:"J6", depends:["SO-02"], hours:1,
      criterion:"Rapport initial généré (avant toute remédiation).", proof:"P5-S4-01", reviewer:"Anouar", playbook:"P5-Identite-socle", note:"À faire AVANT SO-05/SO-06." },
    { id:"SO-03", who:"Soufiane", title:"Pare-feu Windows restreint", req:"P1-S5", level:"S", phase:"J2", depends:["LO-05","SO-02"], hours:2,
      criterion:"dcdiag /test:dns OK ; refus journalisés.", proof:"P1-S5-02", reviewer:"Louki", playbook:"P1-Reseau-socle §10.3" },
    { id:"SO-04", who:"Soufiane", title:"OU, groupes, comptes, tiering", req:"P5-S2", level:"S", phase:"J6", depends:["SO-02b","AN-10"], hours:3,
      criterion:"Domain Admins minimal.", proof:"P5-S2-01", reviewer:"Anouar", playbook:"P5-Identite-socle" },
    { id:"SO-05", who:"Soufiane", title:"GPO mots de passe + test sur compte", req:"P5-S1", level:"S", phase:"J6", depends:["SO-04"], hours:3,
      criterion:"4 paramètres effectifs sur test.gpo.", proof:"P5-S1-01, -02", reviewer:"Anouar", playbook:"P5-Identite-socle" },
    { id:"SO-06", who:"Soufiane", title:"GPO NTLMv2 seul, signatures SMB/LDAP, SMBv1 off", req:"P5-S3", level:"S", phase:"J6", depends:["SO-04"], hours:2,
      criterion:"LmCompatibilityLevel = 5.", proof:"P5-S3-01", reviewer:"Anouar", playbook:"P5-Identite-socle" },
    { id:"SO-07", who:"Soufiane", title:"Remédiations PingCastle + audit « après »", req:"P5-S4", level:"S", phase:"J6", depends:["SO-05","SO-06"], hours:4,
      criterion:"Score amélioré par rapport au rapport « avant ».", proof:"P5-S4-02", reviewer:"Anouar", playbook:"P5-Identite-socle" },
    { id:"SO-08", who:"Soufiane", title:"Politique de snapshots + registre", req:"P4-S3", level:"S", phase:"J5", depends:[], hours:2,
      criterion:"Politique écrite, appliquée sur les 4 PC.", proof:"P4-S3-01", reviewer:"Louki", playbook:"P4-Virtualisation-socle" },
    { id:"SO-09", who:"Soufiane", title:"Kerberoasting (compte faible, remédiation)", req:"P5-C1", level:"C", phase:"J7", depends:["SO-07","LO-10","ZA-06"], hours:4,
      criterion:"Attaque réussit puis échoue après remédiation.", proof:"P5-C1-01, -02", reviewer:"Anouar", playbook:"C-Challenges C7" },
    { id:"SO-10", who:"Soufiane", title:"BloodHound avant / après", req:"P5-C2", level:"C", phase:"J7", depends:["SO-07","LO-10","ZA-06"], hours:5,
      criterion:"Plus de chemin vers Domain Admins.", proof:"P5-C2-01, -02", reviewer:"Louki", playbook:"C-Challenges C8" },
    { id:"SO-11", who:"Soufiane", title:"Dump mémoire du DC pour Volatility", req:"P4-C1", level:"C", phase:"J7", depends:["C9","C10","C11"], hours:1,
      criterion:".vmem + empreinte transmis (chaîne de garde).", proof:"chaîne de garde", reviewer:"Anouar", playbook:"C-Challenges C12", note:"À faire juste avant AN-16 (dernier challenge)." },
    { id:"SO-12", who:"Soufiane", title:"Bonus : FGPP admins", req:"P5-B1", level:"B", phase:"J7", depends:["SO-09","SO-10","AN-16"], hours:1,
      criterion:"FGPP résultante vérifiée.", proof:"P5-B1-01", reviewer:"Louki", playbook:"B-Bonus B2" },
    { id:"SO-13", who:"Soufiane", title:"Bonus : durcissement Windows (LAPS, UAC…)", req:"P2-B1", level:"B", phase:"J7", depends:["SO-09","SO-10","AN-16"], hours:3,
      criterion:"Mesures listées et prouvées.", proof:"P2-B1-02, -03", reviewer:"Zakaria", playbook:"B-Bonus B3" },
    { id:"SO-14", who:"Soufiane", title:"Rédaction : chapitres identité et virtualisation", req:"—", level:"S", phase:"J7", depends:["SO-07","SO-08"], hours:4,
      criterion:"Relu par un autre membre.", proof:"—", reviewer:"Anouar", playbook:"Modele-rapport-audit" },
    // ===== ZAKARIA =====
    { id:"ZA-00", who:"Zakaria", title:"Inventaire PC (8 Go), VMware", req:"P4-S2", level:"S", phase:"J0", depends:[], hours:1,
      criterion:"Inventaire matériel et VMware documentés.", proof:"P0-01", reviewer:"Anouar", playbook:"P0-Preparation" },
    { id:"ZA-01", who:"Zakaria", title:"VM web et db (+ 2e disque db), peers wg-dmz", req:"P1-S3", level:"S", phase:"J1", depends:["LO-02","ZA-00"], hours:4,
      criterion:"Handshake ; curl ifconfig.me = box de Louki.", proof:"P1-S3-01 (web, db)", reviewer:"Louki", playbook:"P0/P1" },
    { id:"ZA-02", who:"Zakaria", title:"nginx TLS 1.2+, 8443/8080, application minimale", req:"P1-S2", level:"S", phase:"J1", depends:["AN-02","ZA-01"], hours:4,
      criterion:"Tests P1-S2 PASS.", proof:"P1-S2-01..04", reviewer:"Anouar", playbook:"P1-Reseau-socle §7" },
    { id:"ZA-02b", who:"Zakaria", title:"Pare-feu local web et db (+ verrouillage carte NAT)", req:"P1-S5", level:"S", phase:"J2", depends:["LO-05","ZA-02"], hours:2,
      criterion:"Test LOCK = REFUS (carte NAT verrouillée).", proof:"P1-S5-02", reviewer:"Louki", playbook:"P1-Reseau-socle §10.2" },
    { id:"ZA-03", who:"Zakaria", title:"Lynis, SSH, services, sudo : web et db", req:"P2-S1..S4", level:"S", phase:"J3", depends:["ZA-02b"], hours:8,
      criterion:"Lynis ≥ 75 sur web et db.", proof:"P2-*", reviewer:"Anouar", playbook:"P2-Systemes-socle" },
    { id:"ZA-04", who:"Zakaria", title:"LUKS2 sur db, clé de secours, en-tête sauvegardé", req:"P3-S1", level:"S", phase:"J4", depends:["ZA-03"], hours:3,
      criterion:"luksDump 2 slots ; volume illisible fermé.", proof:"P3-S1-01..03", reviewer:"Louki", playbook:"P3-Donnees-socle" },
    { id:"ZA-05", who:"Zakaria", title:"PostgreSQL TLS, pg_hba, schéma, application bcrypt", req:"P3-S2", level:"S", phase:"J4", depends:["ZA-04","AN-02"], hours:6,
      criterion:"0 hachage non conforme (bcrypt).", proof:"P3-S2-01, -02", reviewer:"Soufiane", playbook:"P3-Donnees-socle" },
    { id:"ZA-06", who:"Zakaria", title:"Sauvegarde 3-2-1 restic + restauration complète", req:"P3-S3", level:"S", phase:"J4", depends:["ZA-05","AN-05"], hours:6,
      criterion:"Même md5 après restauration S3.", proof:"P3-S3-01..03", reviewer:"Anouar", playbook:"P3-Donnees-socle" },
    { id:"ZA-07", who:"Zakaria", title:"AppArmor nginx en enforce", req:"P2-C1", level:"C", phase:"J7", depends:["ZA-06","LO-10","SO-07","AN-08"], hours:3,
      criterion:"DENIED journalisé (profil enforce).", proof:"P2-C1-01, -02", reviewer:"Louki", playbook:"C-Challenges C3" },
    { id:"ZA-08", who:"Zakaria", title:"Tableau CIS (pilotage, collecte auprès de chacun)", req:"P2-C2", level:"C", phase:"J7", depends:["LO-10"], hours:5,
      criterion:"≥ 20 contrôles par VM.", proof:"P2-C2-01", reviewer:"Anouar", playbook:"C-Challenges C4" },
    { id:"ZA-09", who:"Zakaria", title:"Masquage des données clients avant / après", req:"P3-C1", level:"C", phase:"J7", depends:["ZA-06","LO-10","SO-07","AN-08"], hours:1,
      criterion:"Champs partiels (masqués).", proof:"P3-C1-01, -02", reviewer:"Soufiane", playbook:"C-Challenges C5" },
    { id:"ZA-10", who:"Zakaria", title:"Exercice de perte de clé LUKS", req:"P3-C2", level:"C", phase:"J7", depends:["ZA-06","LO-10","SO-07","AN-08"], hours:2,
      criterion:"Reprise par clé de secours.", proof:"P3-C2-01..03", reviewer:"Louki", playbook:"C-Challenges C6" },
    { id:"ZA-11", who:"Zakaria", title:"Secrets de l'application via systemd-creds", req:"P6-C1", level:"C", phase:"J7", depends:["ZA-06","AN-13"], hours:2,
      criterion:"env sans mot de passe, application fonctionnelle.", proof:"P6-C1-01", reviewer:"Louki", playbook:"C-Challenges C10" },
    { id:"ZA-12", who:"Zakaria", title:"Bonus : dépôt restic immuable (Object Lock)", req:"P3-B1", level:"B", phase:"J7", depends:["AN-16","AN-17"], hours:2,
      criterion:"Suppression refusée.", proof:"P3-B1-01", reviewer:"Louki", playbook:"B-Bonus B5" },
    { id:"ZA-13", who:"Zakaria", title:"Bonus : image Docker de l'application", req:"Bonus A", level:"B", phase:"J7", depends:["AN-16"], hours:2,
      criterion:"Image non-root.", proof:"—", reviewer:"Anouar", playbook:"B-Bonus B7" },
    { id:"ZA-14", who:"Zakaria", title:"Rédaction : chapitres systèmes et données", req:"—", level:"S", phase:"J7", depends:["ZA-06"], hours:4,
      criterion:"Relu par un autre membre.", proof:"—", reviewer:"Soufiane", playbook:"Modele-rapport-audit" },

    // ===== ANOUAR =====
    { id:"AN-00", who:"Anouar", title:"Inventaire PC, VMware, coffre KeePassXC, dépôt GitHub", req:"P4-S2", level:"S", phase:"J0", depends:[], hours:5,
      criterion:"Dépôt + gitleaks + coffre opérationnels.", proof:"P0-04-01", reviewer:"Louki", playbook:"P0-Preparation" },
    { id:"AN-01", who:"Anouar", title:"VM PKI hors ligne, cérémonie racine, AC émettrice", req:"P1-S1", level:"S", phase:"J0", depends:["AN-00"], hours:4,
      criterion:"openssl verify racine → émettrice OK.", proof:"P0-07-01, P1-S1-01, -02", reviewer:"Louki", playbook:"P1-Reseau-socle §6.2-6.3" },
    { id:"AN-02", who:"Anouar", title:"Certificats web, vpn, db ; distribution confiance ; révocation testée", req:"P1-S1", level:"S", phase:"J1", depends:["AN-01"], hours:4,
      criterion:"openssl verify OK ; certificate revoked.", proof:"P1-S1-03..05", reviewer:"Louki", playbook:"P1-Reseau-socle §6.4-6.6" },
    { id:"AN-03", who:"Anouar", title:"Compte AWS sécurisé (root MFA, utilisateur nominatif, budget)", req:"P6", level:"S", phase:"J0", depends:["AN-00"], hours:2,
      criterion:"Root sans clé ; MFA activée ; budget configuré.", proof:"P6-00-01", reviewer:"Soufiane", playbook:"P6-Cloud-socle" },
    { id:"AN-04", who:"Anouar", title:"atl-cli : outils, peer wg-ext, /etc/hosts, pare-feu local", req:"P1-S2", level:"S", phase:"J1", depends:["LO-02","AN-00"], hours:3,
      criterion:"Tests P1-S2 lancés depuis atl-cli.", proof:"P1-S2-*", reviewer:"Zakaria", playbook:"P1-Reseau-socle §8.2" },
    { id:"AN-05", who:"Anouar", title:"Bucket de sauvegarde + svc-backup (dès J4)", req:"P6-S1", level:"S", phase:"J4", depends:["AN-03"], hours:1,
      criterion:"Clé transmise par le coffre (KeePassXC).", proof:"—", reviewer:"Zakaria", playbook:"P6-Cloud-socle", note:"Bloquant pour ZA-06." },
    { id:"AN-06", who:"Anouar", title:"Bucket documents : BPA, chiffrement, versioning, politique, tests", req:"P6-S1", level:"S", phase:"J6", depends:["AN-03"], hours:2,
      criterion:"Accès anonyme refusé.", proof:"P6-S1-01, -02", reviewer:"Zakaria", playbook:"P6-Cloud-socle" },
    { id:"AN-07", who:"Anouar", title:"VPC public/privé, SG, SG par défaut vide", req:"P6-S2", level:"S", phase:"J6", depends:["AN-03"], hours:3,
      criterion:"Aucun 0.0.0.0/0 sur 22/3389.", proof:"P6-S2-01, -02", reviewer:"Louki", playbook:"P6-Cloud-socle" },
    { id:"AN-08", who:"Anouar", title:"CloudTrail + alerte EventBridge/SNS testée", req:"P6-S3", level:"S", phase:"J6", depends:["AN-03"], hours:3,
      criterion:"E-mail reçu.", proof:"P6-S3-01, -02", reviewer:"Louki", playbook:"P6-Cloud-socle" },
    { id:"AN-09", who:"Anouar", title:"Lynis, services, sudo : cli, rca, ica (SSH : cli)", req:"P2-S1..S4", level:"S", phase:"J3", depends:["AN-04"], hours:6,
      criterion:"Lynis ≥ 75.", proof:"P2-*", reviewer:"Louki", playbook:"P2-Systemes-socle" },
    { id:"AN-10", who:"Anouar", title:"Inventaire consolidé des VM et versions", req:"P4-S2", level:"S", phase:"J5", depends:["LO-08","ZA-03","SO-03","AN-09"], hours:2,
      criterion:"Aucune VM fantôme.", proof:"P4-S2-01", reviewer:"Zakaria", playbook:"P4-Virtualisation-socle" },
    { id:"AN-11", who:"Anouar", title:"Politiques Zero Trust reliées aux preuves", req:"P1-C2", level:"C", phase:"J7", depends:["LO-05","AN-02"], hours:2,
      criterion:"3 politiques × 5 dimensions.", proof:"dossier §27", reviewer:"Louki", playbook:"C-Challenges C2" },
    { id:"AN-12", who:"Anouar", title:"Attaque Kerberoasting depuis atl-admin", req:"P5-C1", level:"C", phase:"J7", depends:["SO-09"], hours:2,
      criterion:"hashcat retrouve puis échoue après remédiation.", proof:"P5-C1-01, -02", reviewer:"Soufiane", playbook:"C-Challenges C7" },
    { id:"AN-13", who:"Anouar", title:"IAM moindre privilège, MFA partout, gitleaks historique", req:"P5-C3", level:"C", phase:"J7", depends:["AN-06","AN-07","AN-08"], hours:3,
      criterion:"mfa_active partout ; no leaks.", proof:"P5-C3-01, -02", reviewer:"Soufiane", playbook:"C-Challenges C9" },
    { id:"AN-14", who:"Anouar", title:"Paramètres sensibles dans SSM Parameter Store", req:"P6-C1", level:"C", phase:"J7", depends:["AN-13"], hours:1,
      criterion:"Récupération démontrée.", proof:"P6-C1-02", reviewer:"Zakaria", playbook:"C-Challenges C10" },
    { id:"AN-15", who:"Anouar", title:"Prowler avant / remédiations / après", req:"P6-C2", level:"C", phase:"J7", depends:["AN-13","AN-14"], hours:6,
      criterion:"0 CRITICAL / 0 HIGH.", proof:"P6-C2-01, -02", reviewer:"Zakaria", playbook:"C-Challenges C11" },
    { id:"AN-16", who:"Anouar", title:"Volatility 3 (EN DERNIER des challenges)", req:"P4-C1", level:"C", phase:"J7", depends:["SO-11","AN-15","ZA-07","ZA-08","ZA-09","ZA-10","AN-11","AN-12"], hours:5,
      criterion:"Processus + artefact interprétés.", proof:"P4-C1-01..03", reviewer:"Soufiane", playbook:"C-Challenges C12", note:"Dernier challenge. Requiert le dump mémoire SO-11." },
    { id:"AN-17", who:"Anouar", title:"Bonus : budget testé + SCP", req:"P6-B1", level:"B", phase:"J7", depends:["AN-16"], hours:2,
      criterion:"Alerte + refus par SCP.", proof:"P6-B1-*", reviewer:"Soufiane", playbook:"B-Bonus B1" },
    { id:"AN-18", who:"Anouar", title:"Bonus : OCSP stapling (réponse pré-signée)", req:"P1-B1", level:"B", phase:"J7", depends:["AN-16"], hours:2,
      criterion:"Cert Status: good.", proof:"P1-B1-01", reviewer:"Zakaria", playbook:"B-Bonus B4" },
    { id:"AN-19", who:"Anouar", title:"Bonus : chiffrement des VM sensibles + type 1/2", req:"P4-B1", level:"B", phase:"J7", depends:["AN-16"], hours:2,
      criterion:"VM chiffrées.", proof:"P4-B1-01", reviewer:"Louki", playbook:"B-Bonus B6" },
    { id:"AN-20", who:"Anouar", title:"Bonus A : K3s durci", req:"Bonus A", level:"B", phase:"J7", depends:["AN-16","ZA-13"], hours:12,
      criterion:"App publiée, NetworkPolicy prouvée.", proof:"BA-*", reviewer:"Louki", playbook:"B-Bonus B7" },
    { id:"AN-21", who:"Anouar", title:"Bonus B : réponse à incident (EN DERNIER)", req:"Bonus B", level:"B", phase:"J7", depends:["AN-16"], hours:8,
      criterion:"Rapport complet.", proof:"BB-*", reviewer:"Zakaria", playbook:"B-Bonus B8", note:"Tout dernier. S'appuie sur Volatility." },
    { id:"AN-22", who:"Anouar", title:"Consolidation rapport d'audit, checklist nommage, archive", req:"CdC §10", level:"S", phase:"J7", depends:["AN-16","LO-14","SO-14","ZA-14"], hours:8,
      criterion:"Archive atlas-groupe-{{nn}} déposée.", proof:"—", reviewer:"tous", playbook:"Modele-rapport-audit" }
  ],

  routines: [
  { id:"ALL-01", title:"Journal de bord (docs/journal-de-bord.md)", when:"Chaque séance", who:"Tous", criterion:"Date, auteur, décisions, incidents, temps." },
  { id:"ALL-02", title:"Revue croisée de chaque PR", when:"À chaque PR", who:"Tous", criterion:"Approbation du relecteur désigné." },
  { id:"ALL-03", title:"Mise à jour de evidence/INDEX.md", when:"À chaque preuve", who:"Tous", criterion:"Exigence → fichier → auteur → date." },
  { id:"ALL-04", title:"Point de synchronisation hebdomadaire (30 min)", when:"Chaque semaine", who:"Tous", criterion:"Avancement, blocages, prochaines tâches." },
  { id:"ALL-05", title:"Préparation soutenance : chacun sait tout expliquer", when:"J7", who:"Tous", criterion:"Répétition générale + vidéos de secours des démonstrations." }
  ]
};
window.ZALS_DATA.criticalPath = [
  "LO-00","LO-01","LO-01b","LO-02","ZA-02","LO-03","LO-05","ZA-03","ZA-04","ZA-05","ZA-06","LO-10","AN-16","AN-22"
];

window.ZALS_DATA.timeline = [
  {
    phase: "J0", name: "Préparation", note: "Tout le monde peut démarrer en parallèle sur son propre PC. Objectif : postes prêts, VM créées, dépôt/coffre prêts, écarts envoyés.",
    steps: [
      { label: "Inventaires + VMware (en parallèle)", parallel: true, tasks: ["LO-00","SO-00","ZA-00","AN-00"] },
      { label: "Fondations Louki (hub)", parallel: false, tasks: ["LO-01","LO-01c","LO-01b"] },
      { label: "En parallèle pendant le réseau", parallel: true, tasks: ["AN-01","AN-03","SO-08"] }
    ]
  },
  {
    phase: "J1", name: "Tunnels + PKI + AD + HTTPS", note: "Le cœur du projet. LO-02 débloque les peers. La PKI (Anouar) et l'AD (Soufiane) avancent en parallèle.",
    steps: [
      { label: "WireGuard hub (bloquant)", parallel: false, tasks: ["LO-02"] },
      { label: "Connexion des sites (en parallèle)", parallel: true, tasks: ["SO-01","ZA-01","AN-04"] },
      { label: "Services socle (en parallèle)", parallel: true, tasks: ["SO-02","AN-02","LO-02b"] },
      { label: "Web HTTPS (après PKI + web)", parallel: false, tasks: ["ZA-02"] }
    ]
  },
  {
    phase: "J2", name: "Publication + filtrage + segmentation", note: "On expose le web proprement, puis on verrouille les flux. Point de synchro : démonstration Suricata + matrice.",
    steps: [
      { label: "Publication + tests (séquence courte)", parallel: false, tasks: ["LO-03","LO-04","LO-05"] },
      { label: "Pare-feu locaux + isolation (en parallèle)", parallel: true, tasks: ["LO-06","ZA-02b","SO-03","LO-07"] }
    ]
  },
  {
    phase: "J3", name: "Durcissement systèmes", note: "Lynis avant/après sur chaque VM Linux. Chaque membre durcit ses VM ; Louki/Anouar/Soufiane/Zakaria en parallèle.",
    steps: [
      { label: "Durcissement par propriétaire (en parallèle)", parallel: true, tasks: ["LO-08","ZA-03","AN-09","LO-09"] }
    ]
  },
  {
    phase: "J4", name: "Données (LUKS + bcrypt + 3-2-1)", note: "Séquence très dépendante sur la DB. Le bucket AWS (AN-05) doit être prêt avant la sauvegarde.",
    steps: [
      { label: "Prérequis cloud backup", parallel: false, tasks: ["AN-05"] },
      { label: "Séquence données Zakaria", parallel: false, tasks: ["ZA-04","ZA-05","ZA-06"] }
    ]
  },
  {
    phase: "J5", name: "Virtualisation / preuves d'exploitation", note: "Consolider l'inventaire et la politique snapshots. Peut se caler en parallèle de J3/J4 selon l'avance.",
    steps: [
      { label: "Virtualisation (en parallèle)", parallel: true, tasks: ["SO-08","AN-10"] }
    ]
  },
  {
    phase: "J6", name: "Identité AD + Cloud", note: "Point sensible : PingCastle AVANT les remédiations. Cloud peut avoir été préparé dès J0 (AN-03).",
    steps: [
      { label: "PingCastle « avant » (impératif)", parallel: false, tasks: ["SO-02b"] },
      { label: "AD + cloud (en parallèle)", parallel: true, tasks: ["SO-04","AN-06","AN-07","AN-08"] },
      { label: "GPO / durcissement AD", parallel: true, tasks: ["SO-05","SO-06"] },
      { label: "PingCastle « après »", parallel: false, tasks: ["SO-07"] }
    ]
  },
  {
    phase: "J7", name: "Challenges, bonus, livraison", note: "Les challenges ne commencent qu'après tous les socles validés. Volatility (C12) est le dernier challenge. B8/AN-21 tout à la fin.",
    steps: [
      { label: "Déclencheur : SIEM (débloque plusieurs challenges)", parallel: false, tasks: ["LO-10"] },
      { label: "Challenges en parallèle (selon dépendances)", parallel: true, tasks: ["AN-11","ZA-07","ZA-08","ZA-09","ZA-10","SO-09","SO-10","AN-13"] },
      { label: "Chaîne Kerberoasting + secrets + Prowler", parallel: false, tasks: ["AN-12","ZA-11","AN-14","AN-15"] },
      { label: "Dump puis Volatility (DERNIER challenge)", parallel: false, tasks: ["SO-11","AN-16"] },
      { label: "Bonus (optionnels, si temps restant)", parallel: true, tasks: ["AN-17","SO-12","LO-12","SO-13","AN-18","LO-11","ZA-12","AN-19","ZA-13","AN-20"] },
      { label: "Réponse à incident (tout dernier) + dépôt final", parallel: false, tasks: ["AN-21","LO-14","SO-14","ZA-14","AN-22"] }
    ]
  }
];
