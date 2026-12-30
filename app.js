// ==========================================
// 0. CONFIGURAZIONE CLOUD FIRESTORE REALE
// ==========================================
const firebaseConfig = {
  apiKey: "AIzaSyCCNywuFBpcNMdhNtaGDxqFWRI-_9_-dcc",
  authDomain: "lupus-in-fabula-d1197.firebaseapp.com",
  projectId: "lupus-in-fabula-d1197",
  storageBucket: "lupus-in-fabula-d1197.firebasestorage.app",
  messagingSenderId: "149902777417",
  appId: "1:149902777417:web:95cc3cf21735fe8a6c3398"
};

let db = null;
try {
    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    console.log("🔥 Cloud Firestore connesso con successo!");
} catch (e) {
    console.warn("Firestore fallback su memoria locale:", e);
}

// ==========================================
// 3. STATO GLOBALE DELLA PARTITA E ONLINE
// ==========================================
let gameState = {
    players: [],
    selectedRoles: {},
    deck: [],
    roster: [],
    nightNumber: 1,
    nightSteps: [],
    currentStepIdx: 0,
    nightActions: {},
    abstentions: 0,
    votesMap: {},
    referendum: { active: false, type: null, candidates: [], votes: {} },
    secretLog: [],
    censoredThisDay: false,
    history: {
        lastDamaTarget: null, lastGuardiaTarget: null, lastCensuredTarget: null,
        lastCiecoPair: null, assassinoKills: 0, assassinoBlocked: false,
        ciecoUses: 0, monacaUses: 0, alphaKillsUsed: 0
    }
};

let onlineState = {
    isOnline: false,
    isNarrator: false,
    roomCode: null,
    playerName: null,
    unsubscribeRoom: null,
    unsubscribePlayers: null
};

let currentDistIndex = 0;
let isCardRevealed = false;
let currentTipIdx = 0;

// ==========================================
// 4. INIZIALIZZAZIONE & NAVIGAZIONE
// ==========================================
function initApp() {
    renderRolesGrid();
    loadSavedPlayersLocal();
    renderOnlineSavedNames();
    setupSwipeGesture();
    initHomeAtmosphere();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
    const params=new URLSearchParams(location.search);
    const roomParam=(params.get('room')||'').trim().toUpperCase();
    if (roomParam) {
        onlineState.isOnline=true;
        switchScreen('screen-online-auth');
        document.getElementById('online-room-code').value=roomParam;
        setTimeout(()=>document.getElementById('online-player-name')?.focus(),50);
    } else if (!restoreSavedGameIfAny()) {
        checkActiveSession();
    } else {
        checkActiveSession(true);
    }
    updateUndoButton();
}

function initHomeAtmosphere() {
    const loreEl = document.getElementById('home-lore-text');
    if (loreEl) {
        const randomLore = HOME_LORE_QUOTES[Math.floor(Math.random() * HOME_LORE_QUOTES.length)];
        loreEl.innerText = randomLore;
    }
    currentTipIdx = Math.floor(Math.random() * HOME_RULE_TIPS.length);
    rotateHomeTip();
}

function rotateHomeTip() {
    const tipEl = document.getElementById('home-tip-text');
    if (tipEl) {
        tipEl.innerText = HOME_RULE_TIPS[currentTipIdx % HOME_RULE_TIPS.length];
        currentTipIdx++;
    }
}

function selectMode(mode) {
    clearSavedGame(); resetMatchProgress(); gameState.roster=[]; gameState.players = [];
    if (mode === 'local') {
        onlineState.isOnline = false;
        switchScreen('screen-setup-local');
        renderPlayersChipsLocal();
        validateDeckLocal();
    } else {
        onlineState.isOnline = true;
        switchScreen('screen-online-auth');
    }
}

function goHomeFromSetup() {
    clearSavedGame(); gameState.players = [];
    onlineState.isOnline = false;
    onlineState.roomCode = null;
    if(onlineState.unsubscribeRoom) onlineState.unsubscribeRoom();
    if(onlineState.unsubscribePlayers) onlineState.unsubscribePlayers();
    localStorage.removeItem('lupus_online_session');
    initHomeAtmosphere();
    switchScreen('screen-home');
}

function checkActiveSession(preserveRestoredGame = false) {
    const stored = localStorage.getItem('lupus_online_session');
    if (stored) {
        try {
            const s = JSON.parse(stored);
            if (!db) { localStorage.removeItem('lupus_online_session'); return; }

            db.collection("rooms").doc(s.roomCode).get().then(doc => {
                if (doc.exists && doc.data().status === 'waiting') {
                    onlineState.roomCode = s.roomCode;
                    onlineState.playerName = s.playerName;
                    onlineState.isNarrator = s.isNarrator;
                    onlineState.isOnline = true;

                    if (s.isNarrator) {
                        document.getElementById('display-room-code').innerText = s.roomCode;
                        switchScreen('screen-online-lobby-narrator');
                        listenToRoomPlayers(s.roomCode);
                    } else {
                        document.getElementById('lobby-narrator-name').innerText = "Stanza di " + doc.data().narrator;
                        switchScreen('screen-online-lobby-player');
                        listenToRoomStatus(s.roomCode);
                        listenToRoomPlayers(s.roomCode);
                    }
                } else if (doc.exists && doc.data().status === 'playing' && s.isNarrator) {
                    onlineState.roomCode = s.roomCode;
                    onlineState.playerName = s.playerName;
                    onlineState.isNarrator = true;
                    onlineState.isOnline = true;
                    if (!preserveRestoredGame || !gameState.roster.length) {
                        db.collection("rooms").doc(s.roomCode).collection("players").get().then(snap=>{
                            const players=[]; snap.forEach(d=>players.push(d.data()));
                            if (players.length && players.every(p=>p.role)) {
                                gameState.players=players.map(p=>p.name);
                                gameState.selectedRoles={}; players.forEach(p=>gameState.selectedRoles[p.role.id]=(gameState.selectedRoles[p.role.id]||0)+1);
                                resetMatchProgress();
                                gameState.roster=players.map((p,idx)=>({id:'p_'+idx,name:p.name,role:p.role,cardImage:p.cardImage,isAlive:true,isWolf:p.role.faction==='Lupi'}));
                                addSecretLog('Partita online recuperata dal Narratore dopo ricarica.');
                                narratorStartGame();
                            }
                        }).catch(()=>{});
                    }
                } else if (doc.exists && doc.data().status === 'playing' && !s.isNarrator) {
                    onlineState.roomCode = s.roomCode;
                    onlineState.playerName = s.playerName;
                    onlineState.isNarrator = false;
                    onlineState.isOnline = true;
                    listenToRoomStatus(s.roomCode);
                } else {
                    localStorage.removeItem('lupus_online_session');
                }
            }).catch(() => {
                localStorage.removeItem('lupus_online_session');
            });
        } catch (e) {
            localStorage.removeItem('lupus_online_session');
        }
    }
}

// ==========================================
// 5. GUIDA AI RUOLI & REGOLE (PDF INTERATTIVO)
// ==========================================
function openGuideModal() {
    document.body.style.overflow = 'hidden';
    showGuideListView();
    const container = document.getElementById('guide-roles-list-view');
    if (!container) return;

    container.innerHTML = rolesDB.map(r => {
        let tagClass = 'faction-tag-villici';
        if (r.faction === 'Lupi') tagClass = 'faction-tag-lupi';
        else if (r.faction === 'Solo') tagClass = 'faction-tag-solo';

        return `
            <div class="guide-role-row" onclick="showGuideRoleDetail('${r.id}')">
                <div class="guide-role-left">
                    <span class="guide-role-icon">${r.icon}</span>
                    <span class="guide-role-name">${r.name}</span>
                </div>
                <span class="guide-role-faction-tag ${tagClass}">${r.faction}</span>
            </div>
        `;
    }).join('');

    document.getElementById('guide-modal').classList.remove('hidden');
}

function closeGuideModal() {
    document.body.style.overflow = '';
    const modal = document.getElementById('guide-modal');
    if (modal) modal.classList.add('hidden');
}

function showGuideListView() {
    document.getElementById('guide-roles-list-view').classList.remove('hidden');
    document.getElementById('guide-role-detail-view').classList.add('hidden');
    document.getElementById('guide-header-main').classList.remove('hidden');
}

function showGuideRoleDetail(roleId) {
    const role = rolesDB.find(r => r.id === roleId);
    if (!role) return;

    document.getElementById('guide-roles-list-view').classList.add('hidden');
    document.getElementById('guide-header-main').classList.add('hidden');
    document.getElementById('guide-role-detail-view').classList.remove('hidden');

    const detailContainer = document.getElementById('guide-detail-content');
    
    let thumbPath = `assets/${role.id}.webp`;
    if (role.id === 'lupo') thumbPath = 'assets/lupo_1.webp';
    if (role.id === 'villico') thumbPath = 'assets/villico_1.webp';
    if (role.id === 'amanti') thumbPath = 'assets/amanti_1.webp';

    detailContainer.innerHTML = `
        <div class="guide-detail-card">
            <img src="${thumbPath}" onerror="handleCardImageError(this, '${role.id}')" class="guide-detail-thumb" alt="${role.name}">
            <div>
                <h3 class="guide-detail-title">${role.icon} ${role.name}</h3>
                <span style="font-size:0.8rem; color:var(--gold); font-weight:bold;">FAZIONE: ${role.faction.toUpperCase()}</span>
            </div>
            
            <div class="guide-section-box">
                <div class="guide-section-title">🏆 Come Vinci:</div>
                <div>${role.victory}</div>
            </div>

            <div class="guide-section-box">
                <div class="guide-section-title">⚡ Abilità:</div>
                <div>${role.ability}</div>
            </div>

            <div class="guide-section-box guide-tip-box">
                <div class="guide-section-title">💡 Consiglio Strategico:</div>
                <div>"${role.tip}"</div>
            </div>
        </div>
    `;
}

// ==========================================
// 6. HELPER PARACADUTE IMMAGINI (3 LIVELLI)
// ==========================================
function handleCardImageError(imgEl, roleId) {
    if (imgEl.src.indexOf(`assets/${roleId}_1.webp`) === -1 && (roleId === 'lupo' || roleId === 'villico' || roleId === 'amanti')) {
        imgEl.src = `assets/${roleId}_1.webp`;
    } else if (imgEl.src.indexOf(`assets/${roleId}.webp`) === -1) {
        imgEl.src = `assets/${roleId}.webp`;
    } else {
        imgEl.classList.add('img-fallback-hidden');
    }
}

// ==========================================
// 7. MOTORE MULTIPLAYER (ONLINE)
// ==========================================
function generateRoomCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let code = '';
    for(let i=0; i<4; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    return code;
}

async function createOnlineRoom() {
    const name = document.getElementById('online-player-name').value.trim();
    if(!name) { showAppMessage("Narratore, inserisci il tuo nome per farti riconoscere!"); return; }
    
    let code = generateRoomCode();
    try {
        for (let attempt=0; attempt<20; attempt++) {
            const existing = await db.collection("rooms").doc(code).get();
            if (!existing.exists) break;
            code = generateRoomCode();
        }
    } catch(e) {}
    onlineState.roomCode = code;
    onlineState.playerName = name;
    onlineState.isNarrator = true;
    
    try {
        await db.collection("rooms").doc(code).set({
            status: 'waiting',
            narrator: name,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        localStorage.setItem('lupus_online_session', JSON.stringify({ roomCode: code, playerName: name, isNarrator: true }));
        rememberOnlineName(name);
        document.getElementById('display-room-code').innerText = code;
        showRoomQr(code);
        switchScreen('screen-online-lobby-narrator');
        listenToRoomPlayers(code);
    } catch(e) {
        console.error(e);
        showAppMessage("Errore di connessione ai server!");
    }
}

async function abortOnlineRoom() {
    showAppConfirm("Sei sicuro di voler chiudere ed eliminare la stanza? Tutti i giocatori verranno rimandati al menu iniziale.", async () => {
        try {
            await db.collection("rooms").doc(onlineState.roomCode).update({ status: 'aborted' });
            await db.collection("rooms").doc(onlineState.roomCode).delete();
        } catch(e) { console.error("Errore eliminazione stanza:", e); }
        forceKickToHome();
    });
}

async function joinOnlineRoom() {
    const name = document.getElementById('online-player-name').value.trim();
    const code = document.getElementById('online-room-code').value.trim().toUpperCase();
    
    if(!name || !code) { showAppMessage("Inserisci sia il tuo nome che il codice stanza!"); return; }
    
    try {
        const roomRef = db.collection("rooms").doc(code);
        const doc = await roomRef.get();
        
        if(!doc.exists || doc.data().status === 'aborted') { showAppMessage("Codice Stanza inesistente!"); return; }
        if(doc.data().status !== 'waiting') { showAppMessage("La partita è già iniziata! Non puoi entrare a metà."); return; }
        
        await roomRef.collection("players").doc(name).set({
            name: name,
            joinedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        onlineState.roomCode = code;
        onlineState.playerName = name;
        onlineState.isNarrator = false;
        
        rememberOnlineName(name);
        localStorage.setItem('lupus_online_session', JSON.stringify({ roomCode: code, playerName: name, isNarrator: false }));
        
        document.getElementById('lobby-narrator-name').innerText = "Stanza di " + doc.data().narrator;
        switchScreen('screen-online-lobby-player');
        
        listenToRoomStatus(code);
        listenToRoomPlayers(code);
        
    } catch(e) {
        console.error(e);
        showAppMessage("Errore di connessione alla stanza.");
    }
}

async function leaveOnlineRoom() {
    showAppConfirm("Vuoi abbandonare la stanza?", async () => {
        try { await db.collection("rooms").doc(onlineState.roomCode).collection("players").doc(onlineState.playerName).delete(); }
        catch(e) { console.error("Errore uscita stanza:", e); }
        forceKickToHome();
    });
}

function forceKickToHome(msg) {
    if(msg) showAppMessage(msg);
    localStorage.removeItem('lupus_online_session');
    if(onlineState.unsubscribeRoom) onlineState.unsubscribeRoom();
    if(onlineState.unsubscribePlayers) onlineState.unsubscribePlayers();
    onlineState.isOnline = false;
    onlineState.roomCode = null;
    onlineState.playerName = null;
    onlineState.isNarrator = false;
    gameState.players = [];
    initHomeAtmosphere();
    switchScreen('screen-home');
}

function listenToRoomPlayers(code) {
    if(onlineState.unsubscribePlayers) onlineState.unsubscribePlayers();
    onlineState.unsubscribePlayers = db.collection("rooms").doc(code).collection("players")
        .onSnapshot(snap => {
            gameState.players = [];
            snap.forEach(doc => gameState.players.push(doc.data().name));
            
            if(onlineState.isNarrator) {
                document.getElementById('online-player-count').innerText = gameState.players.length;
                const list = document.getElementById('online-players-list');
                list.innerHTML = gameState.players.map(p => `
                    <div class="player-chip">
                        <span>${escapeHtml(p)}</span>
                        <span class="remove-btn" onclick="kickPlayerOnline(${jsArg(p)})">✕</span>
                    </div>
                `).join('');
                validateDeckOnline();
            } else {
                document.getElementById('lobby-peers-count').innerText = gameState.players.length;
                document.getElementById('lobby-peers-list').innerHTML = gameState.players.map(p => `
                    <div class="player-chip" style="background:#171b26; border-color:#444; color:#ccc;">
                        <span>${escapeHtml(p)}</span>
                    </div>
                `).join('');
            }
        });
}

async function kickPlayerOnline(name) {
    showAppConfirm(`Vuoi rimuovere ${name} dalla stanza?`, async () => {
        try { await db.collection("rooms").doc(onlineState.roomCode).collection("players").doc(name).delete(); }
        catch(e) { console.error(e); }
    });
}

function listenToRoomStatus(code) {
    if(onlineState.unsubscribeRoom) onlineState.unsubscribeRoom();
    onlineState.unsubscribeRoom = db.collection("rooms").doc(code)
        .onSnapshot(async snap => {
            if(!snap.exists) {
                forceKickToHome("La stanza è stata chiusa dal Narratore.");
                return;
            }
            const data = snap.data();
            if(data.status === 'aborted') {
                forceKickToHome("La stanza è stata chiusa dal Narratore.");
            } else if(data && data.status === 'playing') {
                const myDoc = await db.collection("rooms").doc(code).collection("players").doc(onlineState.playerName).get();
                if(myDoc.exists && myDoc.data().role) {
                    showOnlinePlayerCard(myDoc.data());
                }
            }
        });
}

function showOnlinePlayerCard(data) {
    switchScreen('screen-online-player-card');
    document.getElementById('online-my-name').innerText = `IL TUO RUOLO: ${data.role.name.toUpperCase()}`;
    
    const frontImg = document.getElementById('online-card-front-image');
    frontImg.classList.remove('img-fallback-hidden');
    frontImg.onerror = function() {
        handleCardImageError(this, data.role.id);
    };
    frontImg.src = data.cardImage;
    
    document.getElementById('online-card-role-icon').innerText = data.role.icon;
    document.getElementById('online-card-role-name').innerText = data.role.name.toUpperCase();
    document.getElementById('online-card-role-faction').innerText = `FAZIONE: ${data.role.faction}`;
    document.getElementById('online-card-role-desc').innerText = data.role.desc;
}

function flipOnlineCard() {
    const card = document.getElementById('online-player-card-3d');
    const btn = document.getElementById('online-btn-flip');
    
    if(card.classList.contains('flipped')) {
        card.classList.remove('flipped');
        btn.innerHTML = '👁️ SCOPRI CARTA';
    } else {
        card.classList.add('flipped');
        btn.innerHTML = '🙈 COPRI CARTA';
    }
}

async function distributeRolesOnline() {
    resetMatchProgress(); clearSavedGame();
    gameState.deck = [];

    for (const [rId, qty] of Object.entries(gameState.selectedRoles)) {
        if (rId === 'amanti' && qty === 2) {
            const roleObj = rolesDB.find(r => r.id === 'amanti');
            gameState.deck.push({ ...roleObj, cardImage: 'assets/amanti_1.webp' });
            gameState.deck.push({ ...roleObj, cardImage: 'assets/amanti_2.webp' });
        } else if (rId === 'lupo') {
            const roleObj = rolesDB.find(r => r.id === 'lupo');
            for (let i = 0; i < qty; i++) {
                gameState.deck.push({ ...roleObj, cardImage: `assets/lupo_${i + 1}.webp` });
            }
        } else if (rId === 'villico') {
            const roleObj = rolesDB.find(r => r.id === 'villico');
            for (let i = 0; i < qty; i++) {
                gameState.deck.push({ ...roleObj, cardImage: `assets/villico_${i + 1}.webp` });
            }
        } else {
            const roleObj = rolesDB.find(r => r.id === rId);
            for (let i = 0; i < qty; i++) {
                gameState.deck.push({ ...roleObj, cardImage: `assets/${rId}.webp` });
            }
        }
    }

    const shuffledPlayers = cryptoShuffle([...gameState.players]);
    const shuffledDeck = cryptoShuffle([...gameState.deck]);

    gameState.roster = shuffledPlayers.map((name, idx) => ({
        id: 'p_' + idx,
        name: name,
        role: shuffledDeck[idx],
        cardImage: shuffledDeck[idx].cardImage,
        isAlive: true,
        isWolf: shuffledDeck[idx].faction === 'Lupi'
    }));

    try {
        const batch = db.batch();
        const roomRef = db.collection("rooms").doc(onlineState.roomCode);
        
        gameState.roster.forEach(p => {
            const pRef = roomRef.collection("players").doc(p.name);
            batch.update(pRef, { role: p.role, cardImage: p.cardImage });
        });
        
        batch.update(roomRef, { status: 'playing' });
        await batch.commit();

        addSecretLog(`Partita online iniziata con ${gameState.roster.length} giocatori.`);
        narratorStartGame();
    } catch(e) {
        console.error(e);
        showAppMessage("Errore nell'invio dei ruoli. Riprova.");
    }
}

// ==========================================
// 8. SETUP LOCALE & GRIGLIA RUOLI
// ==========================================
async function loadSavedPlayersLocal() {
    let local = JSON.parse(localStorage.getItem('lupus_saved_players') || '[]');
    if (local.length === 0 && db && !localStorage.getItem('lupus_saved_players_migrated')) {
        try {
            const snapshot = await db.collection("players").get();
            const cloud=[]; snapshot.forEach(doc=>cloud.push(doc.data().name));
            local=[...new Set(cloud.filter(Boolean))];
            localStorage.setItem('lupus_saved_players', JSON.stringify(local));
        } catch(e) {}
        localStorage.setItem('lupus_saved_players_migrated','1');
    }
    renderSavedPlayersListLocal(local);
}

function renderSavedPlayersListLocal(saved) {
    const box = document.getElementById('saved-players-section-local');
    const container = document.getElementById('saved-players-chips-local');
    if (saved.length === 0) { if(box) box.classList.add('hidden'); return; }
    if(box) box.classList.remove('hidden');
    if(container) container.innerHTML = saved.map(p => `
        <div class="saved-chip" onclick="addSavedPlayerLocal(${jsArg(p)})">
            <span>+ ${escapeHtml(p)}</span>
            <span class="del-mem" onclick="removePlayerCloudLocal(${jsArg(p)}, event)">✕</span>
        </div>`).join('');
}

function addSavedPlayerLocal(name) {
    if (!gameState.players.includes(name)) {
        gameState.players.push(name);
        renderPlayersChipsLocal();
        validateDeckLocal();
    }
}

async function removePlayerCloudLocal(name, e) {
    e.stopPropagation();
    let local = JSON.parse(localStorage.getItem('lupus_saved_players') || '[]').filter(p => p !== name);
    localStorage.setItem('lupus_saved_players', JSON.stringify(local));
    loadSavedPlayersLocal();
}

function addPlayerLocal() {
    const input = document.getElementById('player-name-local');
    const name = input.value.trim().replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD10-\uDDFF])/g, '');
    if (!name) return;
    if (gameState.players.includes(name)) { showAppMessage('Giocatore già inserito!'); return; }
    
    gameState.players.push(name);
    
    let localSaved = JSON.parse(localStorage.getItem('lupus_saved_players') || '[]');
    if (!localSaved.includes(name)) {
        localSaved.push(name);
        localStorage.setItem('lupus_saved_players', JSON.stringify(localSaved));
    }
    input.value = '';
    renderPlayersChipsLocal();
    validateDeckLocal();
    loadSavedPlayersLocal();
}

function removePlayerLocal(name) {
    gameState.players = gameState.players.filter(p => p !== name);
    renderPlayersChipsLocal();
    validateDeckLocal();
}

function renderPlayersChipsLocal() {
    const list = document.getElementById('players-list-local');
    if(!list) return;
    list.innerHTML = gameState.players.map(p => `
        <div class="player-chip">
            <span>${escapeHtml(p)}</span>
            <span class="remove-btn" onclick="removePlayerLocal(${jsArg(p)})">✕</span>
        </div>
    `).join('');
    document.getElementById('player-count-local').innerText = gameState.players.length;
}

function renderRolesGrid() {
    const gridLocal = document.getElementById('roles-selection-local');
    const gridOnline = document.getElementById('roles-selection-online');
    
    let html = '';
    rolesDB.forEach(r => {
        if(gameState.selectedRoles[r.id] === undefined) gameState.selectedRoles[r.id] = 0;
        html += `
            <div class="role-card-item" id="role-item-${r.id}">
                <div class="role-info-left">
                    <span class="role-icon-small"><img src="${roleThumb(r.id)}" alt=""></span>
                    <div>
                        <div class="role-name-text">${r.name}</div>
                        <div class="role-faction-sub">${r.faction}</div>
                    </div>
                </div>
                <div class="counter-pill">
                    <button onclick="updateRoleCount('${r.id}', -1)">-</button>
                    <span class="role-count-val" data-role="${r.id}">0</span>
                    <button onclick="updateRoleCount('${r.id}', 1)">+</button>
                </div>
            </div>
        `;
    });
    
    if(gridLocal) gridLocal.innerHTML = html;
    if(gridOnline) gridOnline.innerHTML = html;
}

function updateRoleCount(roleId, delta) {
    const role = rolesDB.find(r => r.id === roleId);
    let current = gameState.selectedRoles[roleId];

    if (roleId === 'amanti') {
        if (delta > 0 && current === 0) gameState.selectedRoles[roleId] = 2;
        else if (delta < 0) gameState.selectedRoles[roleId] = 0;
    } else if (role.type === 'unique') {
        let next = current + delta;
        if (next >= 0 && next <= 1) gameState.selectedRoles[roleId] = next;
    } else {
        let next = current + delta;
        if (next >= 0) gameState.selectedRoles[roleId] = next;
    }

    document.querySelectorAll(`.role-count-val[data-role="${roleId}"]`).forEach(el => {
        el.innerText = gameState.selectedRoles[roleId];
        const row = el.closest('.role-card-item');
        if(gameState.selectedRoles[roleId] > 0) row.classList.add('selected');
        else row.classList.remove('selected');
    });

    validateDeckLocal();
    validateDeckOnline();
}

function validateDeckLocal() {
    const totalDeck = Object.values(gameState.selectedRoles).reduce((a, b) => a + b, 0);
    const countSpan = document.getElementById('deck-count-local');
    const btn = document.getElementById('btn-start-local');
    if(!countSpan || !btn) return;
    
    countSpan.innerText = totalDeck;
    if (gameState.players.length >= 3 && gameState.players.length === totalDeck) {
        btn.disabled = false;
        btn.innerText = `CREA MAZZO E ASSEGNA (${totalDeck} GIOCATORI)`;
    } else {
        btn.disabled = true;
        btn.innerText = `CARTE: ${totalDeck} / GIOCATORI: ${gameState.players.length}`;
    }
}

function validateDeckOnline() {
    const totalDeck = Object.values(gameState.selectedRoles).reduce((a, b) => a + b, 0);
    const countSpan = document.getElementById('deck-count-online');
    const btn = document.getElementById('btn-start-online');
    if(!countSpan || !btn) return;
    
    countSpan.innerText = totalDeck;
    if (gameState.players.length >= 3 && gameState.players.length === totalDeck) {
        btn.disabled = false;
        btn.innerText = `DISTRIBUISCI RUOLI ONLINE (${totalDeck} GIOCATORI)`;
    } else {
        btn.disabled = true;
        btn.innerText = `CARTE: ${totalDeck} / GIOCATORI: ${gameState.players.length}`;
    }
}

// ==========================================
// 9. ASSEGNAZIONE LOCALE (CON ANTI-LEAK E VARIANTI SEQUENZIALI)
// ==========================================
function startDistributionLocal() {
    resetMatchProgress(); clearSavedGame();
    gameState.deck = [];

    for (const [rId, qty] of Object.entries(gameState.selectedRoles)) {
        if (rId === 'amanti' && qty === 2) {
            const roleObj = rolesDB.find(r => r.id === 'amanti');
            gameState.deck.push({ ...roleObj, cardImage: 'assets/amanti_1.webp' });
            gameState.deck.push({ ...roleObj, cardImage: 'assets/amanti_2.webp' });
        } else if (rId === 'lupo') {
            const roleObj = rolesDB.find(r => r.id === 'lupo');
            for (let i = 0; i < qty; i++) {
                gameState.deck.push({ ...roleObj, cardImage: `assets/lupo_${i + 1}.webp` });
            }
        } else if (rId === 'villico') {
            const roleObj = rolesDB.find(r => r.id === 'villico');
            for (let i = 0; i < qty; i++) {
                gameState.deck.push({ ...roleObj, cardImage: `assets/villico_${i + 1}.webp` });
            }
        } else {
            const roleObj = rolesDB.find(r => r.id === rId);
            for (let i = 0; i < qty; i++) {
                gameState.deck.push({ ...roleObj, cardImage: `assets/${rId}.webp` });
            }
        }
    }

    const shuffledPlayers = cryptoShuffle([...gameState.players]);
    const shuffledDeck = cryptoShuffle([...gameState.deck]);

    gameState.roster = shuffledPlayers.map((name, idx) => ({
        id: 'p_' + idx,
        name: name,
        role: shuffledDeck[idx],
        cardImage: shuffledDeck[idx].cardImage,
        isAlive: true,
        isWolf: shuffledDeck[idx].faction === 'Lupi'
    }));

    currentDistIndex = 0;
    
    document.getElementById('narrator-hud').classList.remove('open');
    document.getElementById('mobile-hud-btn').classList.add('hidden');
    document.getElementById('narrator-control-bar').classList.add('hidden');
    toggleMobileHUD(false);

    addSecretLog(`Partita locale iniziata con ${gameState.roster.length} giocatori.`);
    switchScreen('screen-distribution-local');
    renderDistCardLocal(); saveGameLocal();
}

function renderDistCardLocal() {
    isCardRevealed = false;
    const card = document.getElementById('player-card-local');
    card.classList.remove('flipped');
    document.getElementById('btn-next-player-local').classList.add('hidden');
    document.getElementById('card-caption-banner-local').classList.add('hidden');
    
    const p = gameState.roster[currentDistIndex];
    
    document.getElementById('dist-player-name').innerText = `TURNO DI: ${p.name.toUpperCase()}`;
    document.getElementById('dist-pass-text').innerText = `Passa il telefono a ${p.name}.`;
    document.getElementById('dist-tap-text').innerText = `${p.name}, tocca la carta per rivelarla.`;

    const frontFace = document.querySelector('#player-card-local .card-front');
    if (frontFace) frontFace.style.visibility = 'hidden';

    const frontImg = document.getElementById('card-front-image-local');
    frontImg.classList.remove('img-fallback-hidden');
    frontImg.onerror = function() {
        handleCardImageError(this, p.role.id);
    };
    frontImg.src = p.cardImage;

    document.getElementById('card-role-icon-local').innerText = p.role.icon;
    document.getElementById('card-role-name-local').innerText = p.role.name.toUpperCase();
    document.getElementById('card-role-faction-local').innerText = `FAZIONE: ${p.role.faction}`;
    document.getElementById('card-role-desc-local').innerText = p.role.desc;

    document.getElementById('caption-role-name-local').innerText = `${p.role.name.toUpperCase()} ${p.role.icon}`;
}

function flipCardLocal() {
    if (isCardRevealed) return;
    
    const frontFace = document.querySelector('#player-card-local .card-front');
    if (frontFace) frontFace.style.visibility = 'visible';
    
    document.getElementById('player-card-local').classList.add('flipped');
    document.getElementById('dist-tap-text').innerText = "Memorizza il ruolo, poi tocca sotto per nascondere.";
    document.getElementById('btn-next-player-local').classList.remove('hidden');
    document.getElementById('card-caption-banner-local').classList.remove('hidden');
    isCardRevealed = true;
}

function nextPlayerDistributionLocal() {
    const frontFace = document.querySelector('#player-card-local .card-front');
    if (frontFace) frontFace.style.visibility = 'hidden';

    currentDistIndex++;
    if (currentDistIndex < gameState.roster.length) { renderDistCardLocal(); saveGameLocal(); }
    else { switchScreen('screen-pass-complete'); saveGameLocal(); }
}

// ==========================================
// 10. FASI NARRATORE (DUSK, NIGHT, DAY) - FIX BLUFF RUOLI MORTI
// ==========================================
function narratorStartGame() {
    document.getElementById('narrator-hud').classList.remove('hidden');
    document.getElementById('mobile-hud-btn').classList.remove('hidden');
    document.getElementById('narrator-control-bar').classList.remove('hidden');

    updateNarratorHUD(); renderSecretLog();
    showDuskTransition(); saveGameLocal();
}

function showDuskTransition() {
    switchScreen('screen-dusk');
    document.getElementById('bar-phase-text').innerText = `NOTTE ${gameState.nightNumber} (IN ARRIVO)`;
    const duskText = getUniqueNarration('dusk');
    document.getElementById('dusk-story-text').innerHTML = `"${duskText}"`;
    updateNarratorHUD(); saveGameLocal();
}

function startNightSteps() {
    pushUndo();
    gameState.nightActions = {
        guardiaTarget: null, damaTarget: null, assassinoTarget: null,
        assassinoRoleGuess: null, wolvesTarget: null, alphaWolfTarget: null,
        amantiShelter: null, ciecoChoice: [], monacaTarget: null,
        veggenteTarget: null, mediumTarget: null, ciecoCounted: false
    };

    buildNightStepsQueue();
    gameState.currentStepIdx = 0;
    switchScreen('screen-night');
    document.getElementById('bar-phase-text').innerText = `NOTTE ${gameState.nightNumber} (FASI)`;
    document.getElementById('night-number-badge').innerText = `NOTTE ${gameState.nightNumber}`;
    renderNightStep(); saveGameLocal();
}

function buildNightStepsQueue() {
    const steps = [];
    const hasRole = (rId) => gameState.roster.some(p => p.role.id === rId);
    const livingAmanti = gameState.roster.filter(p => p.role.id === 'amanti' && p.isAlive);

    if (livingAmanti.length === 2) {
        steps.push({
            id: 'amanti_shelter', title: 'CASA DEGLI AMANTI', icon: '❤️', roleId: 'amanti',
            prompt: gameState.nightNumber === 1 ? 'Gli Amanti si svegliano e scelgono a casa di chi dormire!' : 'Gli Amanti scelgono in quale delle due case passeranno la notte insieme.'
        });
    }

    if (gameState.nightNumber === 1 && hasRole('cappuccetto')) {
        steps.push({ id: 'cappuccetto', title: 'CAPPUCCETTO ROSSO', icon: '👧', roleId: 'cappuccetto', prompt: 'Mostra in segreto l\'identità del Lupo indicato dall\'app a Cappuccetto Rosso.' });
    }

    if (hasRole('guardia')) steps.push({ id: 'guardia', title: 'GUARDIA DEL CORPO', icon: '🛡️', roleId: 'guardia', prompt: 'Chi vuoi sorvegliare stanotte?' });
    if (hasRole('dama')) steps.push({ id: 'dama', title: 'DAMA', icon: '💃', roleId: 'dama', prompt: 'Chi vuoi proteggere nel tuo letto stanotte?' });
    if (hasRole('assassino')) steps.push({ id: 'assassino', title: 'ASSASSINO', icon: '🔪', roleId: 'assassino', prompt: 'Di chi vuoi indovinare il ruolo per sferrare il colpo mortale?' });
    
    steps.push({ id: 'lupi', title: 'BRANCO DEI LUPI', icon: '🐺', roleId: 'lupo', prompt: 'Chi avete deciso all\'unanimità di sbranare stanotte?' });

    if (hasRole('lupo_alpha')) steps.push({ id: 'lupo_alpha', title: 'LUPO ALPHA', icon: '🐺👑', roleId: 'lupo_alpha', prompt: 'Vuoi usare il tuo colpo letale autonomo stanotte?' });
    if (hasRole('cieco')) steps.push({ id: 'cieco', title: 'CIECO', icon: '👁️', roleId: 'cieco', prompt: 'Indica due persone per scoprire se appartengono alla stessa fazione.' });
    if (hasRole('monaca')) steps.push({ id: 'monaca', title: 'MONACA SILENTE', icon: '🙏', roleId: 'monaca', prompt: 'Chi vuoi proteggere dal rogo di domani?' });
    if (hasRole('veggente')) steps.push({ id: 'veggente', title: 'VEGGENTE', icon: '🔮', roleId: 'veggente', prompt: 'Di chi vuoi scrutare la vera anima?' });
    if (gameState.nightNumber > 1 && hasRole('medium')) steps.push({ id: 'medium', title: 'MEDIUM', icon: '🪦', roleId: 'medium', prompt: 'Di quale anima defunta vuoi conoscere la fazione?' });
    if (hasRole('guardia')) steps.push({ id: 'guardia_feedback', title: 'GUARDIA (RESPONSO)', icon: '🛡️', roleId: 'guardia', prompt: 'Comunica alla Guardia se ha intercettato un attacco.' });

    gameState.nightSteps = steps;
}

function renderDeadRoleBluffNotice() {
    return `
        <div style="grid-column: 1/-1; text-align: center; padding: 18px 14px; background: rgba(18, 21, 31, 0.9); border: 1.5px dashed var(--gold-dark); border-radius: 8px; box-shadow: 0 4px 15px rgba(0,0,0,0.5);">
            <div style="font-size: 1.8rem; margin-bottom: 6px;">🎭</div>
            <div style="font-family: 'Cinzel', serif; font-size: 0.95rem; color: var(--gold-bright); font-weight: bold; margin-bottom: 6px;">CHIAMATA DI BLUFF</div>
            <p style="font-size: 0.82rem; color: #bbb; line-height: 1.4; margin: 0;">
                Il giocatore che possiede questo ruolo è <strong>MORTO</strong>.<br>
                Recita la formula ad alta voce per non far capire nulla al villaggio, attendi qualche secondo nel silenzio e premi sotto per avanzare.
            </p>
        </div>
    `;
}

function renderNightStep() {
    const step = gameState.nightSteps[gameState.currentStepIdx];
    document.getElementById('night-step-indicator').innerText = `Fase ${gameState.currentStepIdx + 1}/${gameState.nightSteps.length}`;
    document.getElementById('caller-icon').innerHTML = `<img src="${roleThumb(step.roleId)}" alt="">`;
    document.getElementById('caller-title').innerText = step.title;
    document.getElementById('caller-prompt').innerText = `"${step.prompt}"`;

    const playersOfRole = step.id === 'lupi'
        ? gameState.roster.filter(p => p.isWolf)
        : gameState.roster.filter(p => p.role.id === step.roleId);
    let isRoleAlive = playersOfRole.some(p => p.isAlive);
    let ownerName = '';

    if (playersOfRole.length > 1) {
        ownerName = playersOfRole.map(p => p.isAlive ? p.name : `${p.name} (MORTO)`).join(' e ');
    } else if (playersOfRole.length === 1) {
        const p = playersOfRole[0];
        ownerName = p.isAlive ? p.name : `${p.name} (MORTO - Chiama a vuoto per bluffare)`;
    } else {
        ownerName = step.id === 'lupi' ? 'Nessun Lupo vivo' : 'Ruolo assente';
    }

    document.getElementById('caller-player-name').innerHTML = `Ruolo di: <strong>${ownerName}</strong>`;

    const panel = document.getElementById('action-panel');
    panel.innerHTML = '';

    const living = gameState.roster.filter(p => p.isAlive);
    const dead = gameState.roster.filter(p => !p.isAlive);

    // =========================================================================
    // FIX CRITICO MOTORE: SE IL RUOLO È MORTO, MOSTRA SOLO LA SCHEDA DI BLUFF
    // =========================================================================
    if (!isRoleAlive && step.id !== 'cappuccetto' && step.id !== 'guardia_feedback') {
        panel.innerHTML = renderDeadRoleBluffNotice();
        return;
    }

    if (step.id === 'amanti_shelter') {
        const amantiMembers = gameState.roster.filter(p => p.role.id === 'amanti' && p.isAlive);
        amantiMembers.forEach(am => {
            panel.innerHTML += `<button class="target-btn" onclick="selectNightTarget('amantiShelter', '${am.id}', this)">🏠 Casa di ${escapeHtml(am.name)}</button>`;
        });
    } else if (step.id === 'cappuccetto') {
        const cap = gameState.roster.find(p => p.role.id === 'cappuccetto');
        if (!cap || !cap.isAlive) {
            panel.innerHTML = renderDeadRoleBluffNotice();
            return;
        }
        const aWolf = gameState.roster.find(p => p.isWolf);
        panel.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:15px; background:#1b2030; border-radius:8px; border:1px solid var(--gold-dark);">
            Lupo da mostrare a Cappuccetto: <br><strong style="color:var(--gold); font-size:1.3rem;">🐺 ${aWolf ? aWolf.name : 'Nessun Lupo'}</strong>
        </div>`;
    } else if (step.id === 'dama') {
        living.forEach(p => {
            const isBlocked = (p.id === gameState.history.lastDamaTarget);
            panel.innerHTML += `<button class="target-btn ${isBlocked ? 'disabled' : ''}" ${isBlocked ? 'disabled' : ''} onclick="selectNightTarget('damaTarget', '${p.id}', this)">
                ${p.name} ${isBlocked ? '<small style="display:block; font-size:0.7rem;">(Protetta ieri)</small>' : ''}
            </button>`;
        });
        panel.innerHTML += `<button class="target-btn" style="border-style:dashed;" onclick="selectNightTarget('damaTarget', null, this)">Non protegge nessuno</button>`;
    } else if (step.id === 'guardia') {
        const guardiaPlayer = gameState.roster.find(p => p.role.id === 'guardia');
        living.forEach(p => {
            const isSelf = guardiaPlayer && p.id === guardiaPlayer.id;
            const isBlocked = (p.id === gameState.history.lastGuardiaTarget);
            const cannotPick = isSelf || isBlocked;
            let note = isSelf ? '(Te stessa)' : (isBlocked ? '(Sorvegliato ieri)' : '');
            panel.innerHTML += `<button class="target-btn ${cannotPick ? 'disabled' : ''}" ${cannotPick ? 'disabled' : ''} onclick="selectNightTarget('guardiaTarget', '${p.id}', this)">
                ${p.name} ${cannotPick ? `<small style="display:block; font-size:0.7rem;">${note}</small>` : ''}
            </button>`;
        });
        panel.innerHTML += `<button class="target-btn" style="border-style:dashed;" onclick="selectNightTarget('guardiaTarget', null, this)">Nessuna sorveglianza</button>`;
    } else if (step.id === 'assassino') {
        if (gameState.history.assassinoBlocked) {
            panel.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:15px; color:#ff5555; background:#1b1515; border-radius:8px;">
                ⚠️ L'Assassino ha fallito l'indovinello la notte scorsa: stanotte il suo turno è <strong>BLOCCATO</strong>!
            </div>`;
        } else {
            living.forEach(p => {
                panel.innerHTML += `<button class="target-btn" onclick="selectAssassinoTarget('${p.id}', this)">${escapeHtml(p.name)}</button>`;
            });
            panel.innerHTML += `<button class="target-btn" style="border-style:dashed; grid-column:1/-1;" onclick="skipAssassino(this)">Non agisce stanotte</button>`;
            
            const activeRolesInGame = rolesDB.filter(r => gameState.selectedRoles[r.id] > 0);
            panel.innerHTML += `
                <div id="assassino-guess-container" style="grid-column: 1/-1; display:none; margin-top:10px; border-top:1px solid var(--gold-dark); padding-top:10px;">
                    <p style="font-size:0.85rem; color:var(--gold); margin-bottom:6px; text-align:center;">Seleziona il ruolo che l'Assassino dichiara:</p>
                    <div class="assassino-grid">
                        ${activeRolesInGame.map(r => `
                            <button class="assassino-role-btn" onclick="selectAssassinoGuess('${r.id}', this)">
                                ${r.icon} ${r.name}
                            </button>
                        `).join('')}
                    </div>
                </div>
            `;
        }
    } else if (step.id === 'lupi') {
        const nonWolvesLiving = living.filter(p => !p.isWolf);
        nonWolvesLiving.forEach(p => {
            panel.innerHTML += `<button class="target-btn" onclick="selectNightTarget('wolvesTarget', '${p.id}', this)">${escapeHtml(p.name)}</button>`;
        });
        panel.innerHTML += `<button class="target-btn" style="border-style:dashed;" onclick="selectNightTarget('wolvesTarget', null, this)">Nessun attacco</button>`;
    } else if (step.id === 'lupo_alpha') {
        const maxKills = gameState.players.length <= 10 ? 1 : 2;
        const remainingKills = maxKills - gameState.history.alphaKillsUsed;

        if (remainingKills <= 0) {
            panel.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:15px; color:#aaa; background:#171b26; border-radius:8px;">
                🐺👑 Il Lupo Alpha ha esaurito i suoi colpi autonomi per questa partita (0/${maxKills}).
            </div>`;
        } else {
            const nonWolvesLiving = living.filter(p => !p.isWolf);
            nonWolvesLiving.forEach(p => {
                panel.innerHTML += `<button class="target-btn" onclick="selectNightTarget('alphaWolfTarget', '${p.id}', this)">${escapeHtml(p.name)}</button>`;
            });
            panel.innerHTML += `<button class="target-btn" style="border-style:dashed;" onclick="selectNightTarget('alphaWolfTarget', null, this)">Non usare la kill extra</button>`;
            panel.innerHTML += `<div style="grid-column: 1/-1; text-align:center; font-size:0.8rem; color:var(--gold); margin-top:8px;">Colpi extra rimasti: ${remainingKills}/${maxKills}</div>`;
        }
    } else if (step.id === 'cieco') {
        if (gameState.history.ciecoUses >= 3) {
            panel.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:15px; color:#aaa; background:#171b26; border-radius:8px;">
                👁️ Il Cieco ha esaurito i suoi 3 usi disponibili.
            </div>`;
        } else {
            living.forEach(p => {
                panel.innerHTML += `<button class="target-btn" onclick="selectCiecoPair('${p.id}', this)">${escapeHtml(p.name)}</button>`;
            });
            panel.innerHTML += `<div style="grid-column: 1/-1; text-align:center; font-size:0.8rem; color:var(--gold);">Usi rimasti: ${3 - gameState.history.ciecoUses}/3</div>`;
        }
    } else if (step.id === 'monaca') {
        if (gameState.history.monacaUses >= 2) {
            panel.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:15px; color:#aaa; background:#171b26; border-radius:8px;">
                🙏 La Monaca Silente ha esaurito i suoi 2 usi disponibili.
            </div>`;
        } else {
            living.forEach(p => {
                panel.innerHTML += `<button class="target-btn" onclick="selectNightTarget('monacaTarget', '${p.id}', this)">${escapeHtml(p.name)}</button>`;
            });
            panel.innerHTML += `<button class="target-btn" style="border-style:dashed;" onclick="selectNightTarget('monacaTarget', null, this)">Non protegge nessuno</button>`;
            panel.innerHTML += `<div style="grid-column: 1/-1; text-align:center; font-size:0.8rem; color:var(--gold);">Usi rimasti: ${2 - gameState.history.monacaUses}/2</div>`;
        }
    } else if (step.id === 'veggente') {
        living.forEach(p => {
            panel.innerHTML += `<button class="target-btn" onclick="revealVeggenteLive('${p.id}', this)">${escapeHtml(p.name)}</button>`;
        });
    } else if (step.id === 'medium') {
        if (dead.length === 0) {
            panel.innerHTML = `<p style="grid-column:1/-1; text-align:center; color:#777;">Nessun defunto da interrogare.</p>`;
        } else {
            dead.forEach(p => {
                panel.innerHTML += `<button class="target-btn" onclick="revealMediumGuide('${p.id}', this)">${escapeHtml(p.name)}</button>`;
            });
        }
    } else if (step.id === 'guardia_feedback') {
        const guardiaPlayer = gameState.roster.find(p => p.role.id === 'guardia');
        if (!guardiaPlayer || !guardiaPlayer.isAlive) {
            panel.innerHTML = renderDeadRoleBluffNotice();
            return;
        }
        const saved = checkGuardiaSuccess();
        panel.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:16px; background:#1b2030; border-radius:8px; border:1px solid ${saved ? '#44ff44' : '#444'};">
            Esito per la Guardia: <br>
            <strong style="color:${saved ? '#44ff44' : '#ff5555'}; font-size:1.15rem;">
                ${saved ? `✅ HA SALVATO ${saved.targetName}!<br><span style="font-size:0.95rem; color:#fff;">L'attacco proveniva dal giocatore: <span style="color:var(--gold);">${saved.attackerName}</span></span>` : '❌ Nessun attacco intercettato.'}
            </strong>
        </div>`;
    }
}

function selectNightTarget(key, val, btn) {
    document.querySelectorAll('.target-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    gameState.nightActions[key] = val;
    saveGameLocal();
}

function selectAssassinoTarget(playerId, btn) {
    document.querySelectorAll('.target-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    gameState.nightActions.assassinoTarget = playerId;
    document.getElementById('assassino-guess-container').style.display = 'block';
}

function skipAssassino(btn) {
    document.querySelectorAll('.target-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    gameState.nightActions.assassinoTarget = null;
    gameState.nightActions.assassinoRoleGuess = null;
    document.getElementById('assassino-guess-container').style.display = 'none';
}

function selectAssassinoGuess(roleId, btn) {
    document.querySelectorAll('.assassino-role-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    gameState.nightActions.assassinoRoleGuess = roleId;
}

function selectCiecoPair(playerId, btn) {
    btn.classList.toggle('selected');
    let idx = gameState.nightActions.ciecoChoice.indexOf(playerId);
    if (idx > -1) gameState.nightActions.ciecoChoice.splice(idx, 1);
    else if (gameState.nightActions.ciecoChoice.length < 2) gameState.nightActions.ciecoChoice.push(playerId);
    
    if (gameState.nightActions.ciecoChoice.length === 2) {
        const p1 = gameState.roster.find(p => p.id === gameState.nightActions.ciecoChoice[0]);
        const p2 = gameState.roster.find(p => p.id === gameState.nightActions.ciecoChoice[1]);
        const same = p1.role.faction === p2.role.faction;
        showAppMessage(`Risposta da comunicare al Cieco:\n\n${same ? '👍 STESSA FAZIONE' : '👎 FAZIONI DIVERSE'}`);
        if (!gameState.nightActions.ciecoCounted) {
            gameState.history.ciecoUses++;
            gameState.nightActions.ciecoCounted = true;
        }
    }
    saveGameLocal();
}

function revealVeggenteLive(playerId, btn) {
    document.querySelectorAll('.target-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    const p = gameState.roster.find(pl => pl.id === playerId);
    showAppMessage(`Risposta per il Veggente su ${p.name}:\n\n${p.isWolf ? '🐺 È UN LUPO!' : '🌾 NON È UN LUPO'}`);
}

function revealMediumGuide(playerId, btn) {
    document.querySelectorAll('.target-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    const p = gameState.roster.find(pl => pl.id === playerId);
    let cat = '✋ ALTRO (Villico o ruolo speciale)';
    let gesture = '1 DITO';
    if (p.isWolf) { cat = '🐺 LUPO'; gesture = '2 DITA'; }
    if (p.role.id === 'assassino') { cat = '🔪 ASSASSINO'; gesture = '3 DITA'; }
    showAppMessage(`Responso Medium su ${p.name}:\n\nCategoria: ${cat}\n\nGesto silenzioso da fare al Medium: ${gesture}`);
}

function checkGuardiaSuccess() {
    const guardiaPlayer = gameState.roster.find(p => p.role.id === 'guardia');
    if (!guardiaPlayer || !guardiaPlayer.isAlive || !gameState.nightActions.guardiaTarget) return null;
    
    const target = gameState.roster.find(p => p.id === gameState.nightActions.guardiaTarget);
    if (gameState.nightActions.wolvesTarget === target.id) {
        const aWolf = gameState.roster.filter(p => p.isWolf && p.isAlive).sort(() => Math.random() - 0.5)[0];
        return { targetName: target.name, attackerName: aWolf ? aWolf.name : 'Sconosciuto' };
    }
    if (gameState.nightActions.alphaWolfTarget === target.id) {
        const alpha = gameState.roster.find(p => p.role.id === 'lupo_alpha');
        return { targetName: target.name, attackerName: alpha ? alpha.name : 'Sconosciuto' };
    }
    if (gameState.nightActions.assassinoTarget === target.id && gameState.nightActions.assassinoRoleGuess === target.role.id) {
        const assassin = gameState.roster.find(p => p.role.id === 'assassino');
        return { targetName: target.name, attackerName: assassin ? assassin.name : 'Sconosciuto' };
    }
    return null;
}

function submitNightStep() {
    const step = gameState.nightSteps[gameState.currentStepIdx];
    if (step.id === 'amanti_shelter' && !gameState.nightActions.amantiShelter) {
        showAppMessage('Gli Amanti devono scegliere una casa prima di avanzare.');
        return;
    }
    if (step.id === 'assassino' && gameState.nightActions.assassinoTarget && !gameState.nightActions.assassinoRoleGuess) {
        showAppMessage('Scelta incompleta: seleziona anche il ruolo dichiarato, oppure “Non agisce stanotte”. Non conta come errore e non blocca l’Assassino.');
        return;
    }
    if (step.id === 'cieco' && gameState.nightActions.ciecoChoice.length === 1) {
        showAppMessage('Il Cieco deve indicare due persone, oppure nessuna. Togli la selezione singola per saltare.');
        return;
    }
    pushUndo();
    const targetName = id => gameState.roster.find(p=>p.id===id)?.name || 'nessuno';
    if (step.id === 'amanti_shelter') addSecretLog(`Notte ${gameState.nightNumber}: Amanti a casa di ${targetName(gameState.nightActions.amantiShelter)}.`);
    if (step.id === 'guardia' && gameState.nightActions.guardiaTarget) addSecretLog(`Notte ${gameState.nightNumber}: Guardia sorveglia ${targetName(gameState.nightActions.guardiaTarget)}.`);
    if (step.id === 'dama' && gameState.nightActions.damaTarget) addSecretLog(`Notte ${gameState.nightNumber}: Dama protegge ${targetName(gameState.nightActions.damaTarget)}.`);
    if (step.id === 'assassino' && gameState.nightActions.assassinoTarget) addSecretLog(`Notte ${gameState.nightNumber}: Assassino dichiara ${targetName(gameState.nightActions.assassinoTarget)} come ${rolesDB.find(r=>r.id===gameState.nightActions.assassinoRoleGuess)?.name || gameState.nightActions.assassinoRoleGuess}.`);
    if (step.id === 'lupi' && gameState.nightActions.wolvesTarget) addSecretLog(`Notte ${gameState.nightNumber}: branco attacca ${targetName(gameState.nightActions.wolvesTarget)}.`);
    if (step.id === 'lupo_alpha' && gameState.nightActions.alphaWolfTarget) addSecretLog(`Notte ${gameState.nightNumber}: Alpha usa kill extra su ${targetName(gameState.nightActions.alphaWolfTarget)}.`);
    if (step.id === 'monaca' && gameState.nightActions.monacaTarget) addSecretLog(`Notte ${gameState.nightNumber}: Monaca protegge dal rogo ${targetName(gameState.nightActions.monacaTarget)}.`);
    if (step.id === 'dama') gameState.history.lastDamaTarget = gameState.nightActions.damaTarget;
    if (step.id === 'guardia') gameState.history.lastGuardiaTarget = gameState.nightActions.guardiaTarget;
    if (step.id === 'lupo_alpha' && gameState.nightActions.alphaWolfTarget) gameState.history.alphaKillsUsed++;
    if (step.id === 'monaca' && gameState.nightActions.monacaTarget) gameState.history.monacaUses++;

    gameState.currentStepIdx++;
    if (gameState.currentStepIdx < gameState.nightSteps.length) {
        renderNightStep(); saveGameLocal();
    } else {
        resolveNightOutcomes();
    }
}

// ==========================================
// 11. ESITI NOTTE & ALBA - GUARDIE LOGICHE ANTI-MORTI
// ==========================================
function resolveNightOutcomes() {
    let deathsThisNight = [];
    let transformedLycan = false;
    let plagueTriggered = false;

    // Guardie per le protezioni: attive SOLO se il ruolo protettore è vivo
    const damaPlayer = gameState.roster.find(p => p.role.id === 'dama');
    const guardiaPlayer = gameState.roster.find(p => p.role.id === 'guardia');
    const damaProt = (damaPlayer && damaPlayer.isAlive) ? gameState.nightActions.damaTarget : null;
    const guardiaProt = (guardiaPlayer && guardiaPlayer.isAlive) ? gameState.nightActions.guardiaTarget : null;
    
    // Guardie per gli attacchi: attivi SOLO se chi attacca è vivo
    const wolvesAlive = gameState.roster.some(p => p.isWolf && p.isAlive);
    const wolfTarget = wolvesAlive ? gameState.roster.find(p => p.id === gameState.nightActions.wolvesTarget) : null;

    const alphaPlayer = gameState.roster.find(p => p.role.id === 'lupo_alpha');
    const alphaTarget = (alphaPlayer && alphaPlayer.isAlive) ? gameState.roster.find(p => p.id === gameState.nightActions.alphaWolfTarget) : null;
    
    const amantiShelterId = gameState.nightActions.amantiShelter;

    function handleWolfAttack(target) {
        if (!target) return;
        const isProtected = (target.id === damaProt || target.id === guardiaProt);
        if (target.role.id === 'amanti') {
            if (target.id === amantiShelterId) {
                if (!isProtected) {
                    gameState.roster.filter(p => p.role.id === 'amanti' && p.isAlive).forEach(am => {
                        if (!deathsThisNight.some(d => d.player.id === am.id)) deathsThisNight.push({ player: am, reason: 'wolves' });
                    });
                }
            }
        } else if (target.role.id === 'licantropo') {
            if (!isProtected) {
                target.isWolf = true;
                transformedLycan = true;
            }
        } else {
            if (!isProtected && !deathsThisNight.some(d => d.player.id === target.id)) {
                deathsThisNight.push({ player: target, reason: 'wolves' });
                if (target.role.id === 'appestato') {
                    plagueTriggered = true;
                    const randomWolf = gameState.roster.filter(p => p.isWolf && p.isAlive && p.id !== target.id).sort(() => Math.random() - 0.5)[0];
                    if (randomWolf && !deathsThisNight.some(d => d.player.id === randomWolf.id)) {
                        deathsThisNight.push({ player: randomWolf, reason: 'plague' });
                    }
                }
            }
        }
    }

    handleWolfAttack(wolfTarget);
    handleWolfAttack(alphaTarget);

    const assassinPlayer = gameState.roster.find(p => p.role.id === 'assassino');
    const isAssassinAlive = assassinPlayer && assassinPlayer.isAlive;

    if (gameState.nightActions.assassinoTarget && isAssassinAlive && !gameState.history.assassinoBlocked) {
        const aTarget = gameState.roster.find(p => p.id === gameState.nightActions.assassinoTarget);
        const guess = gameState.nightActions.assassinoRoleGuess;
        const isProtected = (aTarget.id === damaProt || aTarget.id === guardiaProt);

        if (aTarget.role.id === guess) {
            gameState.history.assassinoBlocked = false;
            let inHome = true;
            if (aTarget.role.id === 'amanti' && aTarget.id !== amantiShelterId) inHome = false;

            if (inHome) {
                if (!isProtected) {
                    gameState.history.assassinoKills++;
                    const assassinVictims = aTarget.role.id === 'amanti'
                        ? gameState.roster.filter(p=>p.role.id==='amanti'&&p.isAlive)
                        : [aTarget];
                    assassinVictims.forEach(victim=>{
                        if (!deathsThisNight.some(d => d.player.id === victim.id)) deathsThisNight.push({ player: victim, reason: 'assassin' });
                    });
                    if (true) {
                        if (aTarget.role.id === 'appestato') {
                            plagueTriggered = true;
                            if (!deathsThisNight.some(d => d.player.id === assassinPlayer.id)) {
                                deathsThisNight.push({ player: assassinPlayer, reason: 'plague' });
                            }
                        }
                    }
                }
            }
        } else {
            gameState.history.assassinoBlocked = true;
        }
    } else {
        gameState.history.assassinoBlocked = false;
    }

    if (gameState.nightNumber === 3) {
        const appestato = gameState.roster.find(p => p.role.id === 'appestato' && p.isAlive);
        if (appestato && !deathsThisNight.some(d => d.player.id === appestato.id)) {
            deathsThisNight.push({ player: appestato, reason: 'sickness' });
        }
    }

    deathsThisNight.forEach(d => d.player.isAlive = false);
    buildDawnScreen(deathsThisNight, transformedLycan, plagueTriggered);
    updateNarratorHUD();
}

function buildDawnScreen(deaths, transformedLycan, plagueTriggered) {
    switchScreen('screen-dawn');
    document.getElementById('bar-phase-text').innerText = `ALBA ${gameState.nightNumber}`;
    const prose = document.getElementById('dawn-story-text');
    const summary = document.getElementById('dawn-summary-box');
    const secret = document.getElementById('dawn-secret-box');
    let text = '';
    if (deaths.length === 0 && transformedLycan) {
        text = 'Nessuno è morto stanotte, ma il Licantropo si è svegliato.';
    } else if (deaths.length === 0) {
        text = getUniqueNarration('dawnPeace');
    } else if (deaths.length === 1) {
        text = getUniqueNarration('dawnSingleDeath').replace('{DEAD}', `<strong>${escapeHtml(deaths[0].player.name)}</strong>`);
    } else {
        const deadNames = deaths.map(d => `<strong>${escapeHtml(d.player.name)}</strong>`).join(' e ');
        text = getUniqueNarration('dawnMultiDeath').replace('{DEAD}', deadNames);
    }
    if (transformedLycan && deaths.length > 0) text += '<br><br>Il Licantropo si è svegliato.';
    prose.innerHTML = `"${text}"`;
    summary.innerHTML = deaths.length === 0
        ? '<strong style="color:#44ff44;">Nessun morto stanotte.</strong>'
        : `Decessi confermati: <strong style="color:#ff5555;">${deaths.map(d => escapeHtml(d.player.name)).join(', ')}</strong>`;
    const reasonText = {wolves:'attacco del branco/Alpha', assassin:'Assassino', plague:'vendetta Appestato', sickness:'morte Appestato notte 3'};
    secret.innerHTML = '<strong>SOLO NARRATORE — NON LEGGERE</strong><br>' + (
        deaths.length ? deaths.map(d=>`${escapeHtml(d.player.name)}: ${reasonText[d.reason]||d.reason}`).join('<br>') : 'Nessuna morte da registrare.'
    ) + (transformedLycan ? '<br>Licantropo trasformato e ora nel branco.' : '');
    addSecretLog(`Alba ${gameState.nightNumber}: ${deaths.length ? 'morti ' + deaths.map(d=>d.player.name).join(', ') : 'nessun morto'}${transformedLycan ? '; Licantropo svegliato' : ''}.`);
    saveGameLocal();
    checkVictoryConditions();
}

// ==========================================
// 12. GIORNO, VOTI & REFERENDUM
// ==========================================
function startDayDiscussion() {
    pushUndo();
    switchScreen('screen-day');
    document.getElementById('bar-phase-text').innerText = `GIORNO ${gameState.nightNumber} (TRIBUNALE)`;
    gameState.abstentions = 0;
    gameState.votesMap = {};
    gameState.referendum.active = false;
    gameState.censoredThisDay = false;
    document.getElementById('abstain-count').innerText = '0';

    document.getElementById('standard-voting-view').classList.remove('hidden');
    document.getElementById('referendum-view').classList.add('hidden');
    document.getElementById('day-screen-title').innerText = 'Il Tribunale del Villaggio 🔥';
    document.getElementById('day-screen-subtitle').innerText = 'Assegna i voti espressi dai vivi o registra le astensioni';

    const hasCensore = gameState.roster.some(p => p.role.id === 'censuratore' && p.isAlive);
    const censoreBox = document.getElementById('censore-action-box');
    if (hasCensore) censoreBox.classList.remove('hidden');
    else censoreBox.classList.add('hidden');

    renderVotingGrid();
    updateNarratorHUD(); saveGameLocal();
}

function renderVotingGrid(preserveVotes = false) {
    const grid = document.getElementById('voting-grid');
    grid.innerHTML = '';
    gameState.roster.filter(p => p.isAlive).forEach(p => {
        if (!preserveVotes || gameState.votesMap[p.id] === undefined) gameState.votesMap[p.id] = 0;
        grid.innerHTML += `
            <div class="vote-row">
                <span><strong>${escapeHtml(p.name)}</strong></span>
                <div class="counter-pill">
                    <button onclick="changeVote('${p.id}', -1)">-</button>
                    <span id="vote-${p.id}">${gameState.votesMap[p.id] || 0}</span>
                    <button onclick="changeVote('${p.id}', 1)">+</button>
                </div>
            </div>
        `;
    });
}

function totalDayVotes() {
    return (gameState.abstentions||0) + Object.values(gameState.votesMap||{}).reduce((a,b)=>a+(b||0),0);
}
function changeAbstain(delta) {
    const living=gameState.roster.filter(p=>p.isAlive).length;
    if (delta>0 && totalDayVotes()>=living) { showAppMessage(`Tetto raggiunto: i voti totali non possono superare i ${living} giocatori vivi.`); return; }
    gameState.abstentions += delta;
    if (gameState.abstentions < 0) gameState.abstentions = 0;
    document.getElementById('abstain-count').innerText = gameState.abstentions;
    saveGameLocal();
}
function changeVote(playerId, delta) {
    const living=gameState.roster.filter(p=>p.isAlive).length;
    if (delta>0 && totalDayVotes()>=living) { showAppMessage(`Tetto raggiunto: i voti totali non possono superare i ${living} giocatori vivi.`); return; }
    gameState.votesMap[playerId] = (gameState.votesMap[playerId] || 0) + delta;
    if (gameState.votesMap[playerId] < 0) gameState.votesMap[playerId] = 0;
    document.getElementById(`vote-${playerId}`).innerText = gameState.votesMap[playerId];
    saveGameLocal();
}

function openCensoreModal() {
    if (gameState.censoredThisDay) { showAppMessage('Il Censuratore è già intervenuto oggi.'); return; }
    const living = gameState.roster.filter(p => p.isAlive);
    const modal=document.getElementById('app-message-modal');
    document.getElementById('app-message-title').innerText='Censuratore';
    const body=document.getElementById('app-message-body');
    body.innerHTML='Tocca la persona, oppure l’astensione, a cui togliere 1 voto. Puoi anche non usarlo.';
    const actions=document.getElementById('app-message-actions');
    actions.innerHTML='';
    const addChoice=(label, targetId, disabled=false)=>{
        const btn=document.createElement('button');
        btn.className='btn-gold-action'; btn.innerText=label; btn.disabled=disabled;
        btn.onclick=()=>applyCensore(targetId);
        actions.appendChild(btn);
    };
    living.forEach(p=>{
        const votes=gameState.votesMap[p.id]||0;
        const blocked=p.id===gameState.history.lastCensuredTarget;
        addChoice(`${p.name} — ${votes} voti${blocked?' (bloccato: censurato ieri)':''}`, p.id, votes<=0||blocked);
    });
    addChoice(`Astensione — ${gameState.abstentions||0} voti`, 'abstentions', (gameState.abstentions||0)<=0);
    const cancel=document.createElement('button'); cancel.className='btn-gold-action'; cancel.innerText='NON USARE IL CENSURATORE'; cancel.onclick=closeAppMessage; actions.appendChild(cancel);
    modal.classList.remove('hidden');
}
function applyCensore(targetId) {
    pushUndo();
    if (targetId==='abstentions') {
        gameState.abstentions=Math.max(0,(gameState.abstentions||0)-1);
        document.getElementById('abstain-count').innerText=gameState.abstentions;
        gameState.history.lastCensuredTarget='abstentions';
        addSecretLog(`Giorno ${gameState.nightNumber}: Censuratore toglie 1 voto all’astensione; restano ${gameState.abstentions}.`);
        closeAppMessage();
        showAppMessage(`Voto tolto all’astensione. Astensioni ora: ${gameState.abstentions}.`);
    } else {
        const target=gameState.roster.find(p=>p.id===targetId);
        gameState.votesMap[targetId]=Math.max(0,(gameState.votesMap[targetId]||0)-1);
        document.getElementById(`vote-${targetId}`).innerText=gameState.votesMap[targetId];
        gameState.history.lastCensuredTarget=targetId;
        addSecretLog(`Giorno ${gameState.nightNumber}: Censuratore toglie 1 voto a ${target.name}; restano ${gameState.votesMap[targetId]}.`);
        closeAppMessage();
        showAppMessage(`Voto annullato. ${target.name} ora ha ${gameState.votesMap[targetId]} voti.`);
    }
    gameState.censoredThisDay=true;
    saveGameLocal();
}

function processDayVotes() {
    pushUndo();
    const living = gameState.roster.filter(p => p.isAlive);
    let maxVotes = -1;
    let topPlayers = [];

    living.forEach(p => {
        let v = gameState.votesMap[p.id] || 0;
        if (v > maxVotes) { maxVotes = v; topPlayers = [p]; } 
        else if (v === maxVotes && maxVotes > 0) { topPlayers.push(p); }
    });

    if (maxVotes === 0) { showAppMessage(getUniqueNarration('rogoReprieve')); endDayPhase(); return; }
    if (gameState.abstentions > maxVotes) { showAppMessage(`Astenuti (${gameState.abstentions}) superano voti (${maxVotes}). Nessun rogo!`); endDayPhase(); return; }

    if (topPlayers.length === 1 && maxVotes === gameState.abstentions) { startReferendumCondemn(topPlayers[0]); return; }
    if (topPlayers.length > 1) { startReferendumTie(topPlayers); return; }

    condemnToRogo(topPlayers[0]);
}

function startReferendumTie(candidates) {
    gameState.referendum.active = true;
    gameState.referendum.type = 'tie';
    gameState.referendum.candidates = candidates;
    gameState.referendum.votes = {};

    document.getElementById('standard-voting-view').classList.add('hidden');
    document.getElementById('referendum-view').classList.remove('hidden');
    document.getElementById('day-screen-title').innerText = '⚖️ REFERENDUM DI SPAREGGIO';
    document.getElementById('day-screen-subtitle').innerText = 'I candidati non votano. Il villaggio deve scegliere chi eliminare!';

    const candNames = candidates.map(c => c.name).join(' e ');
    let intro = getUniqueNarration('referendumTieIntro');
    document.getElementById('referendum-intro-text').innerHTML = `"${intro.replace('{CANDIDATES}', `<strong>${candNames}</strong>`)}"`;

    const grid = document.getElementById('referendum-voting-grid');
    grid.innerHTML = '';
    candidates.forEach(c => {
        gameState.referendum.votes[c.id] = 0;
        grid.innerHTML += `
            <div class="vote-row">
                <span>Manda al rogo <strong>${escapeHtml(c.name)}</strong></span>
                <div class="counter-pill">
                    <button onclick="changeReferendumVote('${c.id}', -1)">-</button>
                    <span id="ref-vote-${c.id}">0</span>
                    <button onclick="changeReferendumVote('${c.id}', 1)">+</button>
                </div>
            </div>
        `;
    });
}

function startReferendumCondemn(accused) {
    gameState.referendum.active = true;
    gameState.referendum.type = 'condemn';
    gameState.referendum.candidates = [accused];
    gameState.referendum.votes = { 'burn': 0, 'save': 0 };

    document.getElementById('standard-voting-view').classList.add('hidden');
    document.getElementById('referendum-view').classList.remove('hidden');
    document.getElementById('day-screen-title').innerText = '⚖️ REFERENDUM DI CONDANNA';
    document.getElementById('day-screen-subtitle').innerText = `${accused.name} non vota. Il villaggio decide tra ELIMINARE o GRAZIARE.`;

    let intro = getUniqueNarration('referendumCondemnIntro');
    document.getElementById('referendum-intro-text').innerHTML = `"${intro.replace('{NAME}', `<strong>${accused.name}</strong>`)}"`;

    document.getElementById('referendum-voting-grid').innerHTML = `
        <div class="vote-row">
            <span>🔥 <strong>ELIMINA ${accused.name}</strong></span>
            <div class="counter-pill">
                <button onclick="changeReferendumVote('burn', -1)">-</button>
                <span id="ref-vote-burn">0</span>
                <button onclick="changeReferendumVote('burn', 1)">+</button>
            </div>
        </div>
        <div class="vote-row">
            <span>🕊️ <strong>GRAZIA (Nessuna Morte)</strong></span>
            <div class="counter-pill">
                <button onclick="changeReferendumVote('save', -1)">-</button>
                <span id="ref-vote-save">0</span>
                <button onclick="changeReferendumVote('save', 1)">+</button>
            </div>
        </div>
    `;
}

function changeReferendumVote(key, delta) {
    const living=gameState.roster.filter(p=>p.isAlive).length;
    const eligible=gameState.referendum.type==='tie' ? living-gameState.referendum.candidates.length : living-1;
    const total=Object.values(gameState.referendum.votes||{}).reduce((a,b)=>a+(b||0),0);
    if (delta>0 && total>=eligible) { showAppMessage(`Tetto raggiunto: possono votare al massimo ${eligible} giocatori.`); return; }
    gameState.referendum.votes[key] = (gameState.referendum.votes[key] || 0) + delta;
    if (gameState.referendum.votes[key] < 0) gameState.referendum.votes[key] = 0;
    document.getElementById(`ref-vote-${key}`).innerText = gameState.referendum.votes[key];
    saveGameLocal();
}

function processReferendumVotes() {
    pushUndo();
    if (gameState.referendum.type === 'tie') {
        let maxV = -1, winners = [];
        gameState.referendum.candidates.forEach(c => {
            let v = gameState.referendum.votes[c.id] || 0;
            if (v > maxV) { maxV = v; winners = [c]; }
            else if (v === maxV && maxV > 0) { winners.push(c); }
        });

        if (maxV === 0 || winners.length > 1) { showAppMessage('Pareggio! Nessun rogo eseguito oggi.'); endDayPhase(); } 
        else { condemnToRogo(winners[0]); }
    } else if (gameState.referendum.type === 'condemn') {
        const burnVotes = gameState.referendum.votes['burn'] || 0;
        const saveVotes = gameState.referendum.votes['save'] || 0;
        const accused = gameState.referendum.candidates[0];

        if (burnVotes > saveVotes) condemnToRogo(accused);
        else { showAppMessage(`Il villaggio ha scelto di graziare ${accused.name}! Nessuna morte sul rogo.`); endDayPhase(); }
    }
}

function condemnToRogo(condemned) {
    const monacaPlayer = gameState.roster.find(p => p.role.id === 'monaca');
    const isMonacaAlive = monacaPlayer && monacaPlayer.isAlive;

    if (condemned.id === gameState.nightActions.monacaTarget && isMonacaAlive) {
        showAppMessage(`Il villaggio ha votato ${condemned.name}, ma le preghiere della Monaca Silente lo salvano dal rogo! Nessuna morte.`);
        endDayPhase();
        return;
    }

    condemned.isAlive = false;
    addSecretLog(`Giorno ${gameState.nightNumber}: ${condemned.name} muore al rogo.`);
    if (condemned.role.id === 'amanti') {
        const survivor=gameState.roster.find(p=>p.role.id==='amanti'&&p.isAlive);
        if (survivor) {
            survivor.role={...rolesDB.find(r=>r.id==='villico'), cardImage:survivor.cardImage};
            survivor.isWolf=false;
            addSecretLog(`${survivor.name}, Amante sopravvissuto, da ora gioca come semplice Villico.`);
        }
    }
    showAppMessage(getUniqueNarration('rogoCondemn').replace('{NAME}', condemned.name));

    if (condemned.role.id === 'pazzo') {
        showVictory('pazzo', `Il Pazzo (${condemned.name}) è riuscito a farsi bruciare sul Rogo! Vince la partita da solo all'istante!`);
        return;
    }

    updateNarratorHUD();
    endDayPhase();
}

function endDayPhase() {
    if (checkVictoryConditions()) return;
    gameState.nightNumber++;
    showDuskTransition(); saveGameLocal();
}

// ==========================================
// 13. VITTORIA MAESTOSA
// ==========================================
function checkVictoryConditions() {
    const living = gameState.roster.filter(p => p.isAlive);
    const wolvesLiving = living.filter(p => p.isWolf).length;
    const assassinLiving = living.some(p => p.role.id === 'assassino');

    let requiredKills = 2;
    if (gameState.players.length >= 9 && gameState.players.length <= 12) requiredKills = 3;
    if (gameState.players.length >= 13) requiredKills = 4;
    
    if (living.length === 0) {
        showVictory('pareggio', 'Non resta vivo nessuno: la partita finisce in pareggio, senza vincitori.');
        return true;
    }
    if (gameState.history.assassinoKills >= requiredKills && assassinLiving) {
        showVictory('assassino', `L'Assassino ha raggiunto ${requiredKills} eliminazioni perfette nell'ombra! Trionfa da solo.`);
        return true;
    }

    if (wolvesLiving >= (living.length - wolvesLiving) && !assassinLiving) {
        showVictory('lupi', 'I Lupi eguagliano o superano i Villici superstiti. Le tenebre avvolgono per sempre il villaggio!');
        return true;
    }

    if (wolvesLiving === 0 && !assassinLiving) {
        showVictory('villici', 'Tutte le bestie e le minacce sono state sterminate. I Villici possono finalmente vivere in pace!');
        return true;
    }

    return false;
}

function showVictory(faction, storyText) {
    switchScreen('screen-victory');
    document.getElementById('narrator-control-bar').classList.add('hidden');
    document.getElementById('narrator-hud').classList.remove('open');
    document.getElementById('mobile-hud-btn').classList.add('hidden');
    toggleMobileHUD(false);
    
    localStorage.removeItem('lupus_online_session');
    addSecretLog(`Fine partita: ${storyText}`);
    clearSavedGame();

    const title = document.getElementById('victory-title');
    const icon = document.getElementById('victory-icon');
    const desc = document.getElementById('victory-story');
    const frame = document.getElementById('victory-icon-frame');

    if (faction === 'lupi') {
        title.innerText = 'I LUPI TRIONFANO!';
        icon.innerText = '🐺';
        frame.style.boxShadow = '0 0 35px rgba(200, 0, 0, 0.6)';
    } else if (faction === 'assassino') {
        title.innerText = 'L\'ASSASSINO HA VINTO!';
        icon.innerText = '🔪';
        frame.style.boxShadow = '0 0 35px rgba(120, 50, 200, 0.6)';
    } else if (faction === 'pazzo') {
        title.innerText = 'IL PAZZO TRIONFA!';
        icon.innerText = '🤪';
        frame.style.boxShadow = '0 0 35px rgba(255, 180, 0, 0.6)';
    } else if (faction === 'pareggio') {
        title.innerText = 'PAREGGIO';
        icon.innerText = '⚖️';
        frame.style.boxShadow = '0 0 35px rgba(212,175,55,.55)';
    } else {
        title.innerText = 'I VILLICI HANNO VINTO!';
        icon.innerText = '🌾';
        frame.style.boxShadow = '0 0 35px rgba(50, 180, 50, 0.6)';
    }

    desc.innerHTML = `"${escapeHtml(storyText)}"`;
    renderSecretLog(); updateNarratorHUD();
}

// ==========================================
// 14. REGIA MANUALE & HUD NARRATORE
// ==========================================
function openEmergencyModal() { document.getElementById('emergency-modal').classList.remove('hidden'); }
function closeEmergencyModal() { document.getElementById('emergency-modal').classList.add('hidden'); }

function forceVictory(faction) {
    closeEmergencyModal();
    showVictory(faction, "Vittoria decretata manualmente dal Narratore di gioco.");
}

function abortGameConfirm() {
    showAppConfirm("Sei sicuro di voler interrompere la partita attuale e tornare al menu iniziale?", () => {
        closeEmergencyModal();
        document.getElementById('narrator-control-bar').classList.add('hidden');
        document.getElementById('narrator-hud').classList.add('hidden');
        document.getElementById('mobile-hud-btn').classList.add('hidden');
        toggleMobileHUD(false);
        localStorage.removeItem('lupus_online_session');
        clearSavedGame(); resetMatchProgress(); gameState.roster=[]; gameState.players=[];
        if(onlineState.unsubscribeRoom) onlineState.unsubscribeRoom();
        if(onlineState.unsubscribePlayers) onlineState.unsubscribePlayers();
        initHomeAtmosphere();
        switchScreen('screen-home');
    });
}

function updateNarratorHUD() {
    const list = document.getElementById('hud-roster-list');
    const aliveCount = document.getElementById('hud-alive-count');
    const wolvesCount = document.getElementById('hud-wolves-count');
    const assassinTrackerBox = document.getElementById('hud-assassin-tracker');
    const assassinPips = document.getElementById('assassin-tracker-pips');

    if (!gameState.roster || gameState.roster.length === 0) return;

    const living = gameState.roster.filter(p => p.isAlive);
    const wolves = living.filter(p => p.isWolf);

    aliveCount.innerText = living.length;
    wolvesCount.innerText = wolves.length;

    const hasAssassin = gameState.roster.some(p => p.role.id === 'assassino');
    if (hasAssassin) {
        assassinTrackerBox.classList.remove('hidden');
        
        let requiredKills = 2;
        if (gameState.players.length >= 9 && gameState.players.length <= 12) requiredKills = 3;
        if (gameState.players.length >= 13) requiredKills = 4;
        
        let pipsStr = '';
        for (let i = 0; i < requiredKills; i++) {
            pipsStr += (i < gameState.history.assassinoKills) ? '🟢' : '⚪';
        }
        assassinPips.innerHTML = `${pipsStr} <small style="color:#aaa;">(${gameState.history.assassinoKills}/${requiredKills})</small>`;
    } else {
        assassinTrackerBox.classList.add('hidden');
    }

    const sortedRoster = [...gameState.roster].sort((a, b) => {
        let indexA = HUD_ROLE_ORDER.indexOf(a.role.id);
        let indexB = HUD_ROLE_ORDER.indexOf(b.role.id);
        if (indexA === -1) indexA = 99;
        if (indexB === -1) indexB = 99;
        return indexA - indexB;
    });

    list.innerHTML = sortedRoster.map(p => `
        <div class="hud-row ${p.isAlive ? '' : 'dead'}">
            <span><strong>${escapeHtml(p.name)}</strong> ${p.isWolf && p.isAlive ? '🐺' : ''}</span>
            <span>${p.role.name} ${p.role.icon}</span>
        </div>
    `).join('');
}

function toggleMobileHUD(forceState) {
    const hud = document.getElementById('narrator-hud');
    const backdrop = document.getElementById('hud-backdrop');

    if (forceState !== undefined) {
        if (forceState) {
            hud.classList.add('open');
            hud.style.transform = ''; 
            backdrop.classList.remove('hidden');
        } else {
            hud.classList.remove('open');
            hud.style.transform = ''; 
            backdrop.classList.add('hidden');
        }
    } else {
        hud.classList.toggle('open');
        hud.style.transform = ''; 
        backdrop.classList.toggle('hidden');
    }
}

function setupSwipeGesture() {
    const hud = document.getElementById('narrator-hud');
    let touchStartX = 0;
    let touchCurrentX = 0;

    hud.addEventListener('touchstart', (e) => {
        touchStartX = e.touches[0].clientX;
    }, { passive: true });

    hud.addEventListener('touchmove', (e) => {
        e.preventDefault(); 
        touchCurrentX = e.touches[0].clientX;
        let deltaX = touchCurrentX - touchStartX;
        
        if (deltaX > 0) {
            hud.style.transform = `translateX(${deltaX}px)`;
        }
    }, { passive: false }); 

    hud.addEventListener('touchend', (e) => {
        let deltaX = touchCurrentX - touchStartX;
        if (deltaX > 60) {
            toggleMobileHUD(false);
        } else {
            hud.style.transform = '';
        }
        touchStartX = 0;
        touchCurrentX = 0;
    }, { passive: true });
}

function switchScreen(screenId) {
    currentScreenId = screenId;
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
    window.scrollTo(0, 0);
    saveGameLocal();
}

// Avvio App
initApp();