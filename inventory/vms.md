# Inventaire des VM

Chaque propriétaire ajoute ses VM et actualise leur état après un changement.

| VM | Rôle | PC hôte | OS et version | vCPU | RAM | Disque | Zone | Adresse | État | Snapshot courant | Date |
|---|---|---|---:|---:|---:|---:|---|---|---|---|---|
| atl-cli (provisoire) | client de test | PC-ANOUAR | Ubuntu Server 24.04 | 4 | 4 Go | 25 Go | EXT à configurer | NAT : 192.168.122.99 | allumée | 20261209-J0-installation-propre | 2026-12-09 |

Nom actuel de la VM dans libvirt : `ubuntu24.04` ; nom de l'hôte invité : `atl-cli`. Les deux seront renommés `atl-cli-{{GRPnn}}` après attribution du numéro officiel. Dimensionnement réel retenu par Anouar : 4 vCPU, 4 Go, 25 Go ; le plan initial indiquait 1 vCPU, 2 Go, 20 Go.
