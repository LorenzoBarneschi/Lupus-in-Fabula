let undoStack = [];
let currentScreenId = 'screen-home';
let restoringState = false;

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function jsArg(value) { return JSON.stringify(String(value ?? '')); }
function roleThumb(roleId) {
    const map = {lupo:'assets/lupo_1.webp', villico:'assets/villico_1.webp', amanti:'assets/amanti_1.webp'};
    return map[roleId] || `assets/${roleId}.webp`;
}
function showAppMessage(message, title = 'Lupus in Fabula') {
    const modal = document.getElementById('app-message-modal');
    if (!modal) return;
    document.getElementById('app-message-title').innerText = title;
    document.getElementById('app-message-body').innerText = message;
    const actions = document.getElementById('app-message-actions');
    actions.innerHTML = '<button class="btn-gold-action" onclick="closeAppMessage()">HO CAPITO</button>';
    modal.classList.remove('hidden');
}
function closeAppMessage() { document.getElementById('app-message-modal').classList.add('hidden'); }
function showAppConfirm(message, onConfirm, title = 'Conferma') {
    const modal = document.getElementById('app-message-modal');
    document.getElementById('app-message-title').innerText = title;
    document.getElementById('app-message-body').innerText = message;
    const actions = document.getElementById('app-message-actions');
    actions.innerHTML = '';
    const yes = document.createElement('button'); yes.className='btn-blood-huge'; yes.innerText='SÌ, CONFERMA';
    yes.onclick = () => { closeAppMessage(); onConfirm(); };
    const no = document.createElement('button'); no.className='btn-gold-action'; no.innerText='ANNULLA';
    no.onclick = closeAppMessage;
    actions.append(yes,no); modal.classList.remove('hidden');
}
function addSecretLog(text) {
    if (!Array.isArray(gameState.secretLog)) gameState.secretLog = [];
    gameState.secretLog.push(text);
    renderSecretLog();
}
function renderSecretLog() {
    const text = (gameState.secretLog || []).join('\n');
    const hud = document.getElementById('hud-secret-log'); if (hud) hud.innerText = text || 'Nessun evento registrato.';
    const victory = document.getElementById('victory-secret-log');
    if (victory) victory.innerText = text ? 'RIEPILOGO SEGRETO\n' + text : '';
}
async function shareSecretLog() {
    const text = 'Lupus in Fabula — riepilogo partita\n' + (gameState.secretLog || []).join('\n');
    try {
        if (navigator.share) await navigator.share({title:'Lupus in Fabula', text});
        else { await navigator.clipboard.writeText(text); showAppMessage('Riepilogo copiato.'); }
    } catch(e) { if (e && e.name !== 'AbortError') showAppMessage(text, 'Riepilogo partita'); }
}
function snapshotState() {
    return JSON.stringify({
        gameState, onlineState: {...onlineState, unsubscribeRoom:null, unsubscribePlayers:null},
        currentDistIndex, currentScreenId,
        dawnStory: document.getElementById('dawn-story-text')?.innerHTML || '',
        dawnSummary: document.getElementById('dawn-summary-box')?.innerHTML || '',
        dawnSecret: document.getElementById('dawn-secret-box')?.innerHTML || '',
        duskStory: document.getElementById('dusk-story-text')?.innerHTML || '',
        dayTitle: document.getElementById('day-screen-title')?.innerText || '',
        daySubtitle: document.getElementById('day-screen-subtitle')?.innerText || ''
    });
}
function pushUndo() {
    if (restoringState || !gameState.roster || gameState.roster.length === 0) return;
    undoStack.push(snapshotState());
    if (undoStack.length > 40) undoStack.shift();
    updateUndoButton();
}
function updateUndoButton() {
    const btn = document.getElementById('btn-undo-action');
    if (btn) btn.disabled = undoStack.length === 0;
}
function saveGameLocal() {
    if (restoringState) return;
    try {
        if (gameState.roster && gameState.roster.length && currentScreenId !== 'screen-home' && currentScreenId !== 'screen-victory') {
            localStorage.setItem('lupus_saved_game', snapshotState());
        }
    } catch(e) {}
}
function clearSavedGame() { localStorage.removeItem('lupus_saved_game'); undoStack=[]; updateUndoButton(); }
function applySnapshot(json) {
    const data = JSON.parse(json);
    restoringState = true;
    gameState = data.gameState;
    onlineState = {...onlineState, ...data.onlineState, unsubscribeRoom:onlineState.unsubscribeRoom, unsubscribePlayers:onlineState.unsubscribePlayers};
    currentDistIndex = data.currentDistIndex || 0;
    currentScreenId = data.currentScreenId || 'screen-home';
    document.querySelectorAll('.screen').forEach(x=>x.classList.remove('active'));
    document.getElementById(currentScreenId)?.classList.add('active');
    const inGame = !['screen-home','screen-setup-local','screen-online-auth','screen-online-lobby-narrator','screen-online-lobby-player','screen-distribution-local','screen-pass-complete','screen-online-player-card'].includes(currentScreenId);
    document.getElementById('mobile-hud-btn')?.classList.toggle('hidden', !inGame);
    document.getElementById('narrator-control-bar')?.classList.toggle('hidden', !inGame);
    if (document.getElementById('dawn-story-text')) document.getElementById('dawn-story-text').innerHTML=data.dawnStory||'';
    if (document.getElementById('dawn-summary-box')) document.getElementById('dawn-summary-box').innerHTML=data.dawnSummary||'';
    if (document.getElementById('dawn-secret-box')) document.getElementById('dawn-secret-box').innerHTML=data.dawnSecret||'';
    if (document.getElementById('dusk-story-text')) document.getElementById('dusk-story-text').innerHTML=data.duskStory||'';
    if (currentScreenId==='screen-night') renderNightStep();
    if (currentScreenId==='screen-day') restoreDayScreen(data);
    if (currentScreenId==='screen-distribution-local') renderDistCardLocal();
    renderSecretLog(); updateNarratorHUD(); updateUndoButton();
    restoringState = false;
    saveGameLocal();
}
function restoreDayScreen(data) {
    document.getElementById('day-screen-title').innerText=data.dayTitle||'Il Tribunale del Villaggio 🔥';
    document.getElementById('day-screen-subtitle').innerText=data.daySubtitle||'';
    document.getElementById('abstain-count').innerText=gameState.abstentions||0;
    const hasCensore=gameState.roster.some(p=>p.role.id==='censuratore'&&p.isAlive);
    document.getElementById('censore-action-box').classList.toggle('hidden',!hasCensore);
    if (gameState.referendum && gameState.referendum.active) {
        document.getElementById('standard-voting-view').classList.add('hidden');
        document.getElementById('referendum-view').classList.remove('hidden');
        const grid=document.getElementById('referendum-voting-grid'); grid.innerHTML='';
        if (gameState.referendum.type==='tie') {
            gameState.referendum.candidates.forEach(c=>{grid.innerHTML+=`<div class="vote-row"><span>Manda al rogo <strong>${escapeHtml(c.name)}</strong></span><div class="counter-pill"><button onclick="changeReferendumVote('${c.id}',-1)">-</button><span id="ref-vote-${c.id}">${gameState.referendum.votes[c.id]||0}</span><button onclick="changeReferendumVote('${c.id}',1)">+</button></div></div>`;});
        } else {
            const accused=gameState.referendum.candidates[0];
            grid.innerHTML=`<div class="vote-row"><span>🔥 <strong>ELIMINA ${escapeHtml(accused.name)}</strong></span><div class="counter-pill"><button onclick="changeReferendumVote('burn',-1)">-</button><span id="ref-vote-burn">${gameState.referendum.votes.burn||0}</span><button onclick="changeReferendumVote('burn',1)">+</button></div></div><div class="vote-row"><span>🕊️ <strong>GRAZIA</strong></span><div class="counter-pill"><button onclick="changeReferendumVote('save',-1)">-</button><span id="ref-vote-save">${gameState.referendum.votes.save||0}</span><button onclick="changeReferendumVote('save',1)">+</button></div></div>`;
        }
    } else {
        document.getElementById('standard-voting-view').classList.remove('hidden');
        document.getElementById('referendum-view').classList.add('hidden');
        renderVotingGrid(true);
    }
}
function undoLastAction() {
    const prev=undoStack.pop();
    if (!prev) { showAppMessage('Non c’è nessuna azione da annullare.'); return; }
    applySnapshot(prev); updateUndoButton();
}
function resetMatchProgress() {
    gameState.nightNumber=1; gameState.nightSteps=[]; gameState.currentStepIdx=0; gameState.nightActions={};
    gameState.abstentions=0; gameState.votesMap={}; gameState.referendum={active:false,type:null,candidates:[],votes:{}};
    gameState.secretLog=[]; gameState.censoredThisDay=false;
    gameState.history={lastDamaTarget:null,lastGuardiaTarget:null,lastCensuredTarget:null,lastCiecoPair:null,assassinoKills:0,assassinoBlocked:false,ciecoUses:0,monacaUses:0,alphaKillsUsed:0};
    phraseBags={}; undoStack=[]; updateUndoButton(); renderSecretLog();
}
function restoreSavedGameIfAny() {
    const saved=localStorage.getItem('lupus_saved_game');
    if (!saved) return false;
    try { applySnapshot(saved); return true; } catch(e) { localStorage.removeItem('lupus_saved_game'); return false; }
}
function renderOnlineSavedNames() {
    const box=document.getElementById('online-saved-names'); if(!box) return;
    const names=JSON.parse(localStorage.getItem('lupus_online_saved_names')||'[]');
    box.innerHTML=names.map(n=>`<button type="button" class="saved-chip" onclick="document.getElementById('online-player-name').value=${jsArg(n)}">+ ${escapeHtml(n)}</button>`).join('');
}
function rememberOnlineName(name) {
    let names=JSON.parse(localStorage.getItem('lupus_online_saved_names')||'[]');
    names=[name,...names.filter(n=>n!==name)].slice(0,12);
    localStorage.setItem('lupus_online_saved_names',JSON.stringify(names)); renderOnlineSavedNames();
}
function showRoomQr(code) {
    const box=document.getElementById('room-qr-box'); const img=document.getElementById('room-qr-image');
    if(!box||!img) return;
    const joinUrl=`${location.origin}${location.pathname}?room=${encodeURIComponent(code)}`;
    img.src=`https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(joinUrl)}`;
    box.classList.remove('hidden');
}

