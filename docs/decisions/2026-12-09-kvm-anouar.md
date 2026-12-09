# Hyperviseur du PC d’Anouar

- **Date de décision :** à compléter avec la date de réponse de l’enseignant
- **Statut :** validé selon la confirmation transmise par Anouar ; conserver la réponse de l’enseignant
- **Décision :** KVM/QEMU avec virt-manager sur le PC Fedora d’Anouar
- **Portée :** `atl-cli`, `atl-rca`, `atl-ica` et, en bonus, `atl-k3s`

Le réseau NAT libvirt `default` remplace VMnet8 sur ce poste. Sa passerelle actuelle est `192.168.122.1` et son réseau est `192.168.122.0/24`. Les deux VM PKI auront **aucune interface réseau** après leur installation et leurs mises à jour. Les noms, tailles, adresses du tunnel, captures et snapshots restent à vérifier avec les mêmes critères que le playbook.

La procédure exacte, les versions utilisées et les captures seront ajoutées pendant P0 et P4.
