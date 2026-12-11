let diagramSequence = 0;

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]));
}

function shell(kind, title, description, content) {
  diagramSequence += 1;
  return `
    <figure class="architecture-figure" data-architecture="${kind}">
      <figcaption class="architecture-heading">
        <div class="architecture-heading-copy">
          <span class="architecture-kicker">ATLASLOG / VUE ${kind === 'physical' ? 'PHYSIQUE' : 'LOGIQUE'}</span>
          <h3>${esc(title)}</h3>
          <p>${esc(description)}</p>
        </div>
        <div class="architecture-actions" aria-label="Contrôles du schéma">
          <button type="button" data-arch-zoom="out" aria-label="Réduire le schéma">−</button>
          <button type="button" data-arch-zoom="reset" aria-label="Réinitialiser le zoom">100 %</button>
          <button type="button" data-arch-zoom="in" aria-label="Agrandir le schéma">+</button>
          <button type="button" data-arch-fullscreen aria-label="Afficher le schéma en plein écran">Plein écran</button>
        </div>
      </figcaption>
      <div class="architecture-scroll" tabindex="0" aria-label="Schéma avec défilement horizontal et vertical">${content}</div>
      <div class="architecture-footnote">
        ${kind === 'physical'
          ? '<strong>Point clé :</strong> les VM distantes initient les tunnels. Aucune redirection de port n’est nécessaire chez Soufiane, Zakaria ou Anouar.'
          : '<strong>Lecture :</strong> les flèches vont de l’initiateur vers la destination. Tout flux non explicitement autorisé est refusé et journalisé.'}
      </div>
    </figure>`;
}

function defs(id) {
  return `<defs>
    <marker id="${id}-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" class="arch-arrow-head"/></marker>
    <marker id="${id}-arrow-info" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" class="arch-arrow-info"/></marker>
    <marker id="${id}-arrow-log" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" class="arch-arrow-log"/></marker>
    <marker id="${id}-arrow-admin" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" class="arch-arrow-admin"/></marker>
  </defs>`;
}

function physicalSvg() {
  const id = `arch-physical-${diagramSequence + 1}`;
  return `<svg class="architecture-svg physical-svg" viewBox="0 0 1500 960" role="img" aria-labelledby="${id}-title ${id}-desc">
    <title id="${id}-title">Architecture physique AtlasLog : quatre postes et un hub WireGuard</title>
    <desc id="${id}-desc">Louki héberge le seul équipement exposé, OPNsense, ainsi que le SIEM et le poste d’administration. Soufiane, Zakaria et Anouar hébergent les VM métier qui initient leurs tunnels vers ce hub. Les deux VM de PKI sont sans carte réseau.</desc>
    ${defs(id)}

    <g class="arch-internet-node">
      <rect x="385" y="24" width="730" height="104" rx="18"/>
      <text x="750" y="57" class="arch-node-title" text-anchor="middle">INTERNET ET BOXES DES MEMBRES</text>
      <text x="750" y="82" class="arch-node-sub" text-anchor="middle">Réseau de transport sous-jacent, hors plan 10.100.0.0/24</text>
      <text x="750" y="105" class="arch-node-emphasis" text-anchor="middle">Tous les tunnels aboutissent à la box de Louki, puis à OPNsense</text>
    </g>

    <path d="M205 128V342" class="arch-link local"/>
    <path d="M570 340V128" class="arch-link tunnel" marker-end="url(#${id}-arrow)"/>
    <path d="M925 330V128" class="arch-link tunnel" marker-end="url(#${id}-arrow)"/>
    <path d="M1292 320V128" class="arch-link tunnel" marker-end="url(#${id}-arrow)"/>

    <g class="arch-edge-label"><rect x="49" y="176" width="312" height="60" rx="8"/><text x="205" y="200" text-anchor="middle">Box Louki : seule exposition publique</text><text x="205" y="221" text-anchor="middle" class="arch-edge-sub">Redirection UDP 51821–51824 vers atl-vpn</text></g>
    <g class="arch-edge-label"><rect x="440" y="182" width="260" height="52" rx="8"/><text x="570" y="205" text-anchor="middle">wg-prod · UDP 51821</text><text x="570" y="224" text-anchor="middle" class="arch-edge-sub">Tunnel initié par atl-dc</text></g>
    <g class="arch-edge-label"><rect x="795" y="182" width="260" height="52" rx="8"/><text x="925" y="205" text-anchor="middle">wg-dmz · UDP 51822</text><text x="925" y="224" text-anchor="middle" class="arch-edge-sub">Tunnels initiés par atl-web et atl-db</text></g>
    <g class="arch-edge-label"><rect x="1140" y="182" width="304" height="52" rx="8"/><text x="1292" y="205" text-anchor="middle">wg-ext :51823 · wg-app :51824</text><text x="1292" y="224" text-anchor="middle" class="arch-edge-sub">Tunnels initiés par atl-cli et atl-k3s</text></g>

    <g class="arch-site hub-site">
      <rect x="30" y="262" width="350" height="570" rx="16" class="arch-site-box"/>
      <text x="56" y="296" class="arch-site-title">PC LOUKI · 16 Go · HUB</text>
      <text x="56" y="319" class="arch-site-sub">VMware Workstation · réseau et administration</text>
      <g class="arch-node firewall-node">
        <rect x="60" y="342" width="290" height="128" rx="11"/>
        <text x="205" y="373" class="arch-node-title" text-anchor="middle">atl-vpn · OPNsense</text>
        <text x="205" y="397" class="arch-node-sub" text-anchor="middle">Pare-feu · NAT · WireGuard · Suricata</text>
        <text x="205" y="420" class="arch-node-sub" text-anchor="middle">WAN Bridged + LAN VMnet2</text>
        <text x="205" y="443" class="arch-node-emphasis" text-anchor="middle">.2 / .33 / .65 / .129 / .161</text>
      </g>
      <path d="M205 470V508" class="arch-link local"/>
      <g class="arch-switch"><rect x="86" y="508" width="238" height="40" rx="8"/><text x="205" y="533" text-anchor="middle">VMnet2 host-only · MGMT</text></g>
      <path d="M205 548V570M137 570H273M137 570V584M273 570V584" class="arch-link local"/>
      <g class="arch-node mgmt-node"><rect x="60" y="584" width="154" height="100" rx="9"/><text x="137" y="615" class="arch-node-title" text-anchor="middle">atl-siem</text><text x="137" y="639" class="arch-node-sub" text-anchor="middle">10.100.0.3</text><text x="137" y="661" class="arch-node-sub" text-anchor="middle">Wazuh</text></g>
      <g class="arch-node mgmt-node"><rect x="196" y="584" width="154" height="100" rx="9"/><text x="273" y="615" class="arch-node-title" text-anchor="middle">atl-admin</text><text x="273" y="639" class="arch-node-sub" text-anchor="middle">10.100.0.4</text><text x="273" y="661" class="arch-node-sub" text-anchor="middle">Administration</text></g>
      <text x="205" y="724" class="arch-site-sub" text-anchor="middle">MGMT · 10.100.0.0/27 · passerelle .2</text>
      <text x="205" y="750" class="arch-site-sub" text-anchor="middle">DHCP VMware désactivé</text>
      <text x="205" y="774" class="arch-site-sub" text-anchor="middle">Aucun adaptateur VMnet2 sur le PC hôte</text>
      <text x="205" y="804" class="arch-site-note" text-anchor="middle">GUI OPNsense accessible depuis MGMT uniquement</text>
    </g>

    <g class="arch-site">
      <rect x="405" y="262" width="330" height="570" rx="16" class="arch-site-box"/>
      <text x="431" y="296" class="arch-site-title">PC SOUFIANE · 32 Go</text>
      <text x="431" y="319" class="arch-site-sub">VMware Workstation · identité</text>
      <g class="arch-node prod-node"><rect x="435" y="342" width="270" height="152" rx="11"/><text x="570" y="377" class="arch-node-title" text-anchor="middle">atl-dc · 10.100.0.34/27</text><text x="570" y="403" class="arch-node-sub" text-anchor="middle">Windows Server · AD DS / DNS</text><text x="570" y="428" class="arch-node-sub" text-anchor="middle">Peer WireGuard wg-prod</text><text x="570" y="452" class="arch-node-sub" text-anchor="middle">Passerelle OPNsense : .33</text><text x="570" y="476" class="arch-node-emphasis" text-anchor="middle">PROD · 10.100.0.32/27</text></g>
      <path d="M570 494V536" class="arch-link local"/>
      <g class="arch-node nat-node"><rect x="435" y="536" width="270" height="82" rx="10"/><text x="570" y="568" class="arch-node-title" text-anchor="middle">Carte NAT VMware</text><text x="570" y="593" class="arch-node-sub" text-anchor="middle">Transport du tunnel uniquement</text></g>
      <text x="570" y="665" class="arch-site-sub" text-anchor="middle">Aucune redirection sur la box locale</text>
      <text x="570" y="691" class="arch-site-sub" text-anchor="middle">Administration initiée depuis atl-admin</text>
      <text x="570" y="717" class="arch-site-sub" text-anchor="middle">DNS et journaux autorisés par la matrice</text>
      <text x="570" y="774" class="arch-site-note" text-anchor="middle">Le trafic métier passe par wg0</text>
    </g>

    <g class="arch-site">
      <rect x="760" y="262" width="330" height="570" rx="16" class="arch-site-box"/>
      <text x="786" y="296" class="arch-site-title">PC ZAKARIA · 8 Go</text>
      <text x="786" y="319" class="arch-site-sub">VMware Workstation · web et données</text>
      <g class="arch-node dmz-node"><rect x="790" y="330" width="270" height="112" rx="10"/><text x="925" y="362" class="arch-node-title" text-anchor="middle">atl-web · 10.100.0.66/27</text><text x="925" y="387" class="arch-node-sub" text-anchor="middle">nginx · Flask · :8443 / :8080</text><text x="925" y="411" class="arch-node-sub" text-anchor="middle">Peer WireGuard wg-dmz</text><text x="925" y="432" class="arch-node-emphasis" text-anchor="middle">DMZ · passerelle .65</text></g>
      <g class="arch-node dmz-node"><rect x="790" y="464" width="270" height="112" rx="10"/><text x="925" y="496" class="arch-node-title" text-anchor="middle">atl-db · 10.100.0.67/27</text><text x="925" y="521" class="arch-node-sub" text-anchor="middle">PostgreSQL :5432 · volume LUKS</text><text x="925" y="545" class="arch-node-sub" text-anchor="middle">Peer WireGuard wg-dmz</text><text x="925" y="566" class="arch-node-emphasis" text-anchor="middle">Sauvegarde S3 initiée par atl-db</text></g>
      <path d="M860 576V612M990 576V612" class="arch-link local"/>
      <g class="arch-node nat-node"><rect x="790" y="612" width="270" height="72" rx="10"/><text x="925" y="642" class="arch-node-title" text-anchor="middle">Cartes NAT VMware verrouillées</text><text x="925" y="665" class="arch-node-sub" text-anchor="middle">Transport des tunnels uniquement</text></g>
      <text x="925" y="731" class="arch-site-sub" text-anchor="middle">web vers db : TCP 5432 via OPNsense</text>
      <text x="925" y="757" class="arch-site-sub" text-anchor="middle">Aucune redirection sur la box locale</text>
      <text x="925" y="803" class="arch-site-note" text-anchor="middle">Les deux VM partagent la zone, pas un réseau L2</text>
    </g>

    <g class="arch-site">
      <rect x="1115" y="262" width="355" height="570" rx="16" class="arch-site-box"/>
      <text x="1141" y="296" class="arch-site-title">PC ANOUAR · 32 Go</text>
      <text x="1141" y="319" class="arch-site-sub">Tests externes · bonus · PKI hors ligne</text>
      <g class="arch-node ext-node"><rect x="1145" y="320" width="295" height="100" rx="10"/><text x="1292" y="351" class="arch-node-title" text-anchor="middle">atl-cli · 10.100.0.162/27</text><text x="1292" y="376" class="arch-node-sub" text-anchor="middle">Client de test externe · wg-ext</text><text x="1292" y="399" class="arch-node-emphasis" text-anchor="middle">EXT · passerelle .161</text></g>
      <g class="arch-node app-node"><rect x="1145" y="440" width="295" height="100" rx="10"/><text x="1292" y="471" class="arch-node-title" text-anchor="middle">atl-k3s · 10.100.0.130/27</text><text x="1292" y="496" class="arch-node-sub" text-anchor="middle">Bonus uniquement · wg-app</text><text x="1292" y="519" class="arch-node-emphasis" text-anchor="middle">APP · passerelle .129</text></g>
      <g class="arch-node nat-node"><rect x="1145" y="560" width="295" height="64" rx="10"/><text x="1292" y="588" class="arch-node-title" text-anchor="middle">NAT VMware</text><text x="1292" y="610" class="arch-node-sub" text-anchor="middle">Transport WireGuard uniquement</text></g>
      <g class="arch-node offline-node"><rect x="1145" y="650" width="295" height="112" rx="10"/><text x="1292" y="681" class="arch-node-title" text-anchor="middle">atl-rca / atl-ica</text><text x="1292" y="706" class="arch-node-sub" text-anchor="middle">PKI à deux niveaux · aucune IP</text><text x="1292" y="730" class="arch-node-sub" text-anchor="middle">Aucune carte réseau</text><text x="1292" y="751" class="arch-node-emphasis" text-anchor="middle">Transfert par support USB</text></g>
      <text x="1292" y="803" class="arch-site-note" text-anchor="middle">La PKI ne rejoint jamais le réseau</text>
    </g>

    <g class="arch-physical-legend">
      <path d="M70 891H132" class="arch-link tunnel"/><text x="148" y="896" class="arch-caption">Tunnel WireGuard initié par la VM distante</text>
      <path d="M590 891H652" class="arch-link local"/><text x="668" y="896" class="arch-caption">Liaison locale ou WAN du hub</text>
      <rect x="1060" y="875" width="44" height="30" rx="5" class="arch-offline-swatch"/><text x="1120" y="896" class="arch-caption">VM isolée, sans réseau</text>
      <text x="750" y="936" class="arch-caption" text-anchor="middle">Le schéma représente le transport. Les autorisations applicatives sont détaillées dans la vue logique et la matrice F01–F27.</text>
    </g>
  </svg>`;
}

function logicalSvg() {
  const id = `arch-logical-${diagramSequence + 1}`;
  return `<svg class="architecture-svg logical-svg" viewBox="0 0 1500 1080" role="img" aria-labelledby="${id}-title ${id}-desc">
    <title id="${id}-title">Architecture logique AtlasLog : zones, filtrage central et sens des flux</title>
    <desc id="${id}-desc">OPNsense filtre les échanges entre EXT, DMZ, PROD, MGMT et APP. Les flux externes aboutissent au NAT puis au serveur web. Le web contacte la base via OPNsense. L’administration part uniquement de atl-admin et les journaux aboutissent à atl-siem.</desc>
    ${defs(id)}

    <g class="arch-zone ext-zone"><rect x="40" y="54" width="360" height="224" rx="15"/><text x="66" y="89" class="arch-zone-title">EXT · CONFIANCE NULLE</text><text x="66" y="115" class="arch-zone-sub">10.100.0.160/27 · passerelle .161</text><g class="arch-node ext-node"><rect x="70" y="145" width="300" height="100" rx="9"/><text x="220" y="179" class="arch-node-title" text-anchor="middle">atl-cli · .162</text><text x="220" y="204" class="arch-node-sub" text-anchor="middle">Client de test externe</text><text x="220" y="226" class="arch-node-sub" text-anchor="middle">Aucun accès d’administration</text></g></g>

    <g class="arch-deny-note"><rect x="480" y="54" width="540" height="224" rx="15"/><text x="750" y="91" class="arch-zone-title" text-anchor="middle">POLITIQUE DE FILTRAGE</text><text x="750" y="124" class="arch-node-emphasis" text-anchor="middle">DENY BY DEFAULT + JOURNAL DES REFUS</text><text x="510" y="158" class="arch-node-sub">F19 : PROD vers MGMT refusé, hors journaux Wazuh</text><text x="510" y="184" class="arch-node-sub">F20 / F21 : DMZ vers PROD ou MGMT refusé</text><text x="510" y="210" class="arch-node-sub">F22 : EXT limité aux publications F12 / F13</text><text x="510" y="236" class="arch-node-sub">F23 / F24 : base et administration strictement réservées</text><text x="510" y="260" class="arch-node-sub">F25 / F99 : tout le reste est refusé</text></g>

    <g class="arch-zone dmz-zone"><rect x="1100" y="34" width="360" height="340" rx="15"/><text x="1126" y="70" class="arch-zone-title">DMZ · SERVICES EXPOSÉS</text><text x="1126" y="96" class="arch-zone-sub">10.100.0.64/27 · passerelle .65</text><g class="arch-node dmz-node"><rect x="1130" y="124" width="300" height="94" rx="9"/><text x="1280" y="157" class="arch-node-title" text-anchor="middle">atl-web · .66</text><text x="1280" y="182" class="arch-node-sub" text-anchor="middle">nginx :8443 / :8080</text><text x="1280" y="203" class="arch-node-sub" text-anchor="middle">Application Flask</text></g><g class="arch-node dmz-node"><rect x="1130" y="242" width="300" height="98" rx="9"/><text x="1280" y="275" class="arch-node-title" text-anchor="middle">atl-db · .67</text><text x="1280" y="300" class="arch-node-sub" text-anchor="middle">PostgreSQL :5432 · LUKS</text><text x="1280" y="322" class="arch-node-sub" text-anchor="middle">Accessible depuis atl-web uniquement</text></g></g>

    <g class="arch-node firewall-node central-firewall"><rect x="570" y="400" width="360" height="210" rx="20"/><text x="750" y="447" class="arch-firewall-title" text-anchor="middle">OPNsense</text><text x="750" y="480" class="arch-node-title" text-anchor="middle">Pare-feu stateful · NAT · WireGuard · IDS</text><text x="750" y="510" class="arch-node-sub" text-anchor="middle">MGMT .2 · PROD .33 · DMZ .65</text><text x="750" y="535" class="arch-node-sub" text-anchor="middle">APP .129 · EXT .161</text><text x="750" y="568" class="arch-firewall-rule" text-anchor="middle">Une interface WireGuard par zone distante</text><text x="750" y="590" class="arch-node-sub" text-anchor="middle">Les réponses aux flux autorisés sont stateful</text></g>

    <g class="arch-zone mgmt-zone"><rect x="40" y="750" width="430" height="260" rx="15"/><text x="66" y="786" class="arch-zone-title">MGMT · CONFIANCE HAUTE</text><text x="66" y="812" class="arch-zone-sub">10.100.0.0/27 · VMnet2 local chez Louki</text><g class="arch-node mgmt-node"><rect x="66" y="846" width="180" height="126" rx="9"/><text x="156" y="879" class="arch-node-title" text-anchor="middle">atl-admin · .4</text><text x="156" y="904" class="arch-node-sub" text-anchor="middle">SSH · RDP · HTTPS</text><text x="156" y="927" class="arch-node-sub" text-anchor="middle">Outils AD et audits</text><text x="156" y="950" class="arch-node-emphasis" text-anchor="middle">Seul poste d’administration</text></g><g class="arch-node mgmt-node"><rect x="264" y="846" width="180" height="126" rx="9"/><text x="354" y="879" class="arch-node-title" text-anchor="middle">atl-siem · .3</text><text x="354" y="904" class="arch-node-sub" text-anchor="middle">Wazuh · TCP 1514</text><text x="354" y="927" class="arch-node-sub" text-anchor="middle">Syslog · TCP 514</text><text x="354" y="950" class="arch-node-emphasis" text-anchor="middle">Centralisation des journaux</text></g></g>

    <g class="arch-zone app-zone"><rect x="565" y="790" width="370" height="190" rx="15"/><text x="591" y="826" class="arch-zone-title">APP · BONUS UNIQUEMENT</text><text x="591" y="852" class="arch-zone-sub">10.100.0.128/27 · passerelle .129</text><g class="arch-node app-node"><rect x="591" y="882" width="318" height="68" rx="9"/><text x="750" y="911" class="arch-node-title" text-anchor="middle">atl-k3s · .130</text><text x="750" y="934" class="arch-node-sub" text-anchor="middle">F26 vers atl-db · F27 publication dédiée</text></g></g>

    <g class="arch-zone prod-zone"><rect x="1030" y="750" width="430" height="230" rx="15"/><text x="1056" y="786" class="arch-zone-title">PROD · IDENTITÉ</text><text x="1056" y="812" class="arch-zone-sub">10.100.0.32/27 · passerelle .33</text><g class="arch-node prod-node"><rect x="1056" y="846" width="378" height="100" rx="9"/><text x="1245" y="879" class="arch-node-title" text-anchor="middle">atl-dc · .34 · AD DS / DNS</text><text x="1245" y="904" class="arch-node-sub" text-anchor="middle">Administration initiée depuis MGMT uniquement</text><text x="1245" y="927" class="arch-node-sub" text-anchor="middle">DNS relayé par Unbound · journaux vers SIEM</text></g></g>

    <path d="M275 278C355 340 480 362 612 400" class="arch-link allowed" marker-end="url(#${id}-arrow-info)"/>
    <g class="arch-edge-label"><rect x="310" y="304" width="255" height="58" rx="7"/><text x="437" y="328" text-anchor="middle">F12 / F13 · atl-cli vers .161</text><text x="437" y="349" text-anchor="middle" class="arch-edge-sub">TCP 443 et 80 uniquement</text></g>
    <path d="M916 422C1010 362 1050 250 1130 183" class="arch-link allowed" marker-end="url(#${id}-arrow-info)"/>
    <g class="arch-edge-label"><rect x="938" y="286" width="188" height="58" rx="7"/><text x="1032" y="310" text-anchor="middle">NAT vers atl-web</text><text x="1032" y="331" text-anchor="middle" class="arch-edge-sub">443→8443 · 80→8080</text></g>

    <path d="M1130 206C1040 260 1040 408 930 466" class="arch-link allowed" marker-end="url(#${id}-arrow-info)"/>
    <path d="M930 510C1035 488 1050 346 1130 295" class="arch-link allowed" marker-end="url(#${id}-arrow-info)"/>
    <g class="arch-edge-label"><rect x="952" y="392" width="174" height="58" rx="7"/><text x="1039" y="416" text-anchor="middle">F11 · web vers db</text><text x="1039" y="437" text-anchor="middle" class="arch-edge-sub">TCP 5432 via OPNsense</text></g>

    <path d="M190 750C240 665 440 650 625 610" class="arch-link admin" marker-end="url(#${id}-arrow-admin)"/>
    <g class="arch-edge-label"><rect x="278" y="644" width="270" height="60" rx="7"/><text x="413" y="668" text-anchor="middle">F01–F04 · administration</text><text x="413" y="689" text-anchor="middle" class="arch-edge-sub">atl-admin vers OPNsense et les VM</text></g>
    <path d="M875 610C980 664 1070 720 1160 846" class="arch-link admin" marker-end="url(#${id}-arrow-admin)"/>
    <g class="arch-edge-label"><rect x="944" y="666" width="236" height="58" rx="7"/><text x="1062" y="690" text-anchor="middle">SSH / RDP / HTTPS / AD</text><text x="1062" y="711" text-anchor="middle" class="arch-edge-sub">F10 : Unbound relaie aussi le DNS AD</text></g>

    <path d="M1120 846C1040 760 965 680 855 610" class="arch-link logs" marker-end="url(#${id}-arrow-log)"/>
    <path d="M570 532C475 570 445 716 380 846" class="arch-link logs" marker-end="url(#${id}-arrow-log)"/>
    <g class="arch-edge-label"><rect x="420" y="704" width="240" height="58" rx="7"/><text x="540" y="728" text-anchor="middle">F06–F08 · journaux</text><text x="540" y="749" text-anchor="middle" class="arch-edge-sub">Wazuh 1514 · syslog 514</text></g>

    <path d="M750 790V610" class="arch-link app-flow" marker-end="url(#${id}-arrow-info)"/>
    <g class="arch-edge-label"><rect x="770" y="678" width="188" height="52" rx="7"/><text x="864" y="701" text-anchor="middle">F26 / F27 · bonus APP</text><text x="864" y="720" text-anchor="middle" class="arch-edge-sub">5432 · publication 8444</text></g>

    <path d="M246 882H264" class="arch-link admin" marker-end="url(#${id}-arrow-admin)"/>
    <text x="255" y="834" class="arch-caption" text-anchor="middle">F05 · HTTPS local</text>

    <g class="arch-logical-legend">
      <path d="M70 1043H125" class="arch-link allowed"/><text x="140" y="1048" class="arch-caption">Flux applicatif ou publication</text>
      <path d="M440 1043H495" class="arch-link admin"/><text x="510" y="1048" class="arch-caption">Administration autorisée</text>
      <path d="M790 1043H845" class="arch-link logs"/><text x="860" y="1048" class="arch-caption">Journaux vers le SIEM</text>
      <text x="1450" y="1048" class="arch-caption" text-anchor="end">DNS / NTP : F09 · mises à jour et S3 : F14–F17 · WireGuard : F18</text>
    </g>
  </svg>`;
}

function logicalFlowTable() {
  const rows = [
    ['F01–F05', 'atl-admin', 'OPNsense, VM, atl-dc et atl-siem', '443 / 22 / 3389 / AD', 'Administration depuis MGMT uniquement'],
    ['F06–F08', 'VM et OPNsense', 'atl-siem', '1514 / 1515 temporaire / 514', 'Journaux Wazuh, pare-feu et Suricata'],
    ['F09–F10', 'Chaque VM et Unbound', 'Passerelle de zone et atl-dc', '53 / 123', 'DNS, NTP et relais de la zone Active Directory'],
    ['F11', 'atl-web', 'atl-db via OPNsense', 'TCP 5432', 'Seul flux applicatif vers PostgreSQL'],
    ['F12–F13', 'atl-cli', 'atl-web via NAT OPNsense', '443→8443 / 80→8080', 'Seule publication depuis EXT'],
    ['F14–F17', 'DMZ, PROD et MGMT', 'Internet ou S3', '80 / 443', 'Mises à jour et sauvegarde hors site'],
    ['F18', 'VM distantes via Internet', 'WAN OPNsense', 'UDP 51821–51824', 'Arrivée des instances WireGuard au hub'],
    ['F19–F25', 'Zones non autorisées', 'MGMT, PROD, base ou administration', 'Tout autre flux', 'Refus et journalisation'],
    ['F26–F27', 'APP et EXT', 'atl-db et atl-k3s', '5432 / 8444', 'Flux réservés au bonus K3s'],
  ];
  return `<div class="architecture-flow-table"><div class="architecture-table-heading"><div><span class="architecture-kicker">RÉFÉRENCE DES FLUX</span><h4>Matrice synthétique</h4></div><span>Politique par défaut : refuser</span></div><div class="table-wrapper"><table><thead><tr><th>Règles</th><th>Source</th><th>Destination</th><th>Ports</th><th>Finalité</th></tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p>Les identifiants renvoient à la matrice complète du dossier d’architecture. Tout flux non listé est refusé par défaut.</p></div>`;
}

export function architectureMarkup(kind = 'physical') {
  if (kind === 'logical') {
    return `${shell('logical', 'Cinq zones, un filtrage central, des flux dans le bon sens', 'La publication, l’accès à la base, l’administration et les journaux sont distingués visuellement. La matrice ci-dessous lève toute ambiguïté sur les ports.', logicalSvg())}${logicalFlowTable()}`;
  }
  return shell('physical', 'Quatre postes, quatre sites, un seul hub exposé', 'La partie haute représente le transport Internet. La partie basse localise précisément chaque VM, sa zone et sa carte réseau. La PKI reste physiquement déconnectée.', physicalSvg());
}

export function enhanceArchitectures(root) {
  if (!root) return;
  for (const diagram of Array.from(root.querySelectorAll('pre.mermaid'))) {
    const source = diagram.textContent || '';
    let kind = null;
    if (source.includes('subgraph PCL') && source.includes('wg-prod')) kind = 'physical';
    else if (source.includes('subgraph EXT') && source.includes('deny-by-default')) kind = 'logical';
    if (!kind) continue;
    const block = diagram.closest('.mermaid-block') || diagram;
    const holder = document.createElement('div');
    holder.innerHTML = architectureMarkup(kind);
    block.replaceWith(...holder.childNodes);
  }
  bindArchitectureControls(root);
}

export function bindArchitectureControls(root) {
  for (const figure of Array.from(root.querySelectorAll('.architecture-figure:not([data-bound])'))) {
    figure.dataset.bound = 'true';
    const scroller = figure.querySelector('.architecture-scroll');
    const reset = figure.querySelector('[data-arch-zoom="reset"]');
    const fullscreenButton = figure.querySelector('[data-arch-fullscreen]');
    let zoom = 1;
    const applyZoom = () => {
      const svg = figure.querySelector('.architecture-svg');
      if (svg) {
        svg.style.width = `${Math.round(zoom * 100)}%`;
        svg.style.minWidth = `${Math.round(1120 * zoom)}px`;
      }
      if (reset) reset.textContent = `${Math.round(zoom * 100)} %`;
    };
    const updateFullscreenLabel = () => {
      if (fullscreenButton) fullscreenButton.textContent = document.fullscreenElement === figure || figure.classList.contains('is-expanded') ? 'Quitter le plein écran' : 'Plein écran';
    };
    figure.addEventListener('click', async (event) => {
      const zoomButton = event.target.closest('[data-arch-zoom]');
      if (zoomButton) {
        const action = zoomButton.dataset.archZoom;
        zoom = action === 'reset' ? 1 : Math.min(1.75, Math.max(0.65, zoom + (action === 'in' ? 0.15 : -0.15)));
        applyZoom();
        return;
      }
      if (event.target.closest('[data-arch-fullscreen]')) {
        if (figure.classList.contains('is-expanded')) {
          figure.classList.remove('is-expanded');
          document.body.classList.remove('architecture-expanded');
        } else {
          try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await figure.requestFullscreen();
          } catch {
            figure.classList.add('is-expanded');
            document.body.classList.add('architecture-expanded');
          }
        }
        updateFullscreenLabel();
      }
    });
    figure.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement === figure) scroller?.scrollTo({ left: 0, top: 0 });
      updateFullscreenLabel();
    });
    applyZoom();
  }
}
