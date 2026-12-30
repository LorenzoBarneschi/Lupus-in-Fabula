// ==========================================
// 1. DATABASE RUOLI, GUIDA STRATEGICA (PDF) & VARIANTI
// ==========================================
const rolesDB = [
    { 
        id: 'villico', name: 'Villico', type: 'multiple', faction: 'Villici', icon: '🌾', 
        desc: 'Nessun potere speciale, ma la tua parola e il tuo voto sono fondamentali.',
        victory: 'Quando tutti i Lupi sono stati eliminati e l\'Assassino è fuori gioco.',
        ability: 'Nessuna abilità notturna. Partecipa attivamente alla discussione e al voto del rogo durante il giorno.',
        tip: 'Sei il ruolo più libero della partita: nessuno ti cerca, nessuno ti teme. Usa questa libertà per osservare, ascoltare e costruire argomenti convincenti. Le partite le vincono spesso i Villici che parlano bene!'
    },
    { 
        id: 'lupo', name: 'Lupo', type: 'multiple', faction: 'Lupi', icon: '🐺', 
        desc: 'Di notte cacci col branco scegliendo all\'unanimità chi sbranare.',
        victory: 'Quando i Lupi sono in numero uguale o superiore a tutti gli altri giocatori vivi e l\'Assassino è fuori gioco.',
        ability: 'Ogni notte tutti i Lupi si risvegliano insieme, si riconoscono e scelgono in segreto una vittima da eliminare all\'unanimità.',
        tip: 'Di giorno non attirare sospetti: accusa, partecipa, sembrate normali. Di notte coordinatevi senza fare rumore. Il vostro nemico più pericoloso è il Veggente: eliminatelo appena riuscite a individuarlo!'
    },
    { 
        id: 'lupo_alpha', name: 'Lupo Alpha', type: 'unique', faction: 'Lupi', icon: '🐺👑', 
        desc: 'Partecipa al branco e possiede una kill autonoma extra una tantum.',
        victory: 'Con i Lupi, stesse condizioni di vittoria.',
        ability: 'Partecipa alla scelta notturna col branco. In più, può effettuare 1 kill autonoma extra a partita (fino a 10 giocatori) o 2 (da 11+ giocatori).',
        tip: 'La kill aggiuntiva è preziosa: non sprecarla subito. Il momento giusto è quando hai un bersaglio pericoloso che il branco non vuole colpire, o per creare confusione mandando fuori due giocatori in una sola notte!'
    },
    { 
        id: 'licantropo', name: 'Licantropo', type: 'unique', faction: 'Villici', icon: '🌕', 
        desc: 'Inizia come villico. Se morso dai Lupi, non muore ma si trasforma in Lupo.',
        victory: 'Prima della trasformazione vince con i Villici; dopo la trasformazione vince con i Lupi.',
        ability: 'Inizia la partita come un normale Villico ignaro. Se i Lupi lo attaccano di notte e non è protetto, non muore ma diventa a tutti gli effetti un Lupo.',
        tip: 'Prima di trasformarti gioca esattamente come un Villico. Dopo la trasformazione dovrai cambiare completamente mentalità e coordinarti col branco senza che nessuno capisca il cambiamento!'
    },
    { 
        id: 'dama', name: 'Dama', type: 'unique', faction: 'Villici', icon: '💃', 
        desc: 'Protegge un giocatore ogni notte dalla morte (non la stessa persona per 2 notti).',
        victory: 'Con i Villici.',
        ability: 'Ogni notte sceglie un giocatore (può scegliere anche sé stessa). Se quel giocatore viene attaccato durante la notte, non muore.',
        tip: 'Non usare la protezione sempre sulla stessa persona: diventa prevedibile. Prova a intuire chi è il bersaglio più probabile della notte. Proteggere sé stessa è legittimo, soprattutto se pensi di essere scoperta!'
    },
    { 
        id: 'veggente', name: 'Veggente', type: 'unique', faction: 'Villici', icon: '🔮', 
        desc: 'Ogni notte scopre se un giocatore vivente è un Lupo o Non-Lupo.',
        victory: 'Con i Villici.',
        ability: 'Ogni notte indica un giocatore vivo al Narratore e riceve una risposta secca: è un Lupo oppure no.',
        tip: 'Sei il ruolo più pericoloso per i Lupi e loro lo sanno. Non rivelarti troppo presto o diventi il loro primo bersaglio. Costruisci fiducia gradualmente prima di accusare apertamente!'
    },
    { 
        id: 'medium', name: 'Medium', type: 'unique', faction: 'Villici', icon: '🪦', 
        desc: 'Dalla seconda notte interroga un defunto per scoprirne la categoria.',
        victory: 'Con i Villici.',
        ability: 'Dalla seconda notte può indicare un giocatore già eliminato. Il Narratore gli rivela la categoria di appartenenza: Lupo, Assassino o Altro (Villico/Speciale).',
        tip: 'Le tue informazioni sono certezze assolute: un morto non mente. Usale per smontare le difese di chi si spaccia per ruoli già morti e smentire i bluff costruiti!'
    },
    { 
        id: 'guardia', name: 'Guardia del Corpo', type: 'unique', faction: 'Villici', icon: '🛡️', 
        desc: 'Sorveglia un bersaglio (non sé stessa). Se attaccato lo salva e scopre l\'aggressore.',
        victory: 'Con i Villici.',
        ability: 'Ogni notte sceglie un giocatore da sorvegliare (non sé stessa, no consecutivi). Se attaccato, non muore e la Guardia scopre il nome esatto dell\'attaccante!',
        tip: 'Hai il potere più esplosivo del gioco: puoi scoprire un Lupo o l\'Assassino con certezza. Sorveglia i ruoli che si espongono durante il giorno o chi è nel mirino logico dei mostri!'
    },
    { 
        id: 'cieco', name: 'Cieco', type: 'unique', faction: 'Villici', icon: '👁️', 
        desc: 'Confronta due giocatori per scoprire se appartengono alla stessa fazione (max 3 usi).',
        victory: 'Con i Villici.',
        ability: 'Ogni notte può indicare due giocatori. Riceve responso: Stessa Fazione o Fazioni Diverse (max 3 usi, no stessa coppia consecutiva).',
        tip: 'Non cercare subito i Lupi: costruisci una rete. Se sai che A è buono e A risulta della stessa fazione di B, allora anche B è buono. Puoi mappare mezzo villaggio!'
    },
    { 
        id: 'monaca', name: 'Monaca Silente', type: 'unique', faction: 'Villici', icon: '🙏', 
        desc: 'Protegge un bersaglio dalla condanna al rogo per il giorno successivo (max 2 usi).',
        victory: 'Con i Villici.',
        ability: 'Di notte indica un giocatore. Se viene condannato al rogo il giorno dopo, la condanna fallisce e il giocatore sopravvive anonimamente (max 2 usi).',
        tip: 'Ogni uso è prezioso: non sprecarlo all\'inizio. Il momento giusto è quando sei quasi certa che il rogo colpirà un innocente chiave o un alleato in pericolo!'
    },
    { 
        id: 'cappuccetto', name: 'Cappuccetto Rosso', type: 'unique', faction: 'Villici', icon: '👧', 
        desc: 'La primissima notte scopre l\'identità segreta di uno dei Lupi.',
        victory: 'Con i Villici.',
        ability: 'Solo durante la prima notte il Narratore le mostra l\'identità di un Lupo a caso (che non sa di essere stato scoperto).',
        tip: 'Hai una certezza assoluta fin dall\'inizio. Rivelarla subito ti espone come bersaglio; aspettare troppo rischia di farti morire. Trova il momento di svolta per incastrare il Lupo!'
    },
    { 
        id: 'censuratore', name: 'Censuratore', type: 'unique', faction: 'Villici', icon: '🔕', 
        desc: 'Durante il voto diurno può annullare in segreto 1 voto contro un sospettato.',
        victory: 'Con i Villici.',
        ability: 'Agisce dopo il voto diurno a occhi chiusi: sceglie un giocatore e annulla 1 voto a suo carico (non la stessa persona per due turni consecutivi).',
        tip: 'Il tuo potere è invisibile ma può ribaltare un rogo o salvare un alleato in parità. Usalo con astuzia per salvare chi sta per essere arso ingiustamente!'
    },
    { 
        id: 'appestato', name: 'Appestato', type: 'unique', faction: 'Villici', icon: '☣️', 
        desc: 'Se sbranato trascina chi lo ha ucciso nella tomba. Muore solo dopo la 3ª notte.',
        victory: 'Con i Villici.',
        ability: 'Se viene ucciso di notte dai Lupi o dall\'Assassino, trascina il suo assalitore nella tomba con sé. Se entro la fine della notte 3 non viene attaccato, muore da solo di malattia.',
        tip: 'Il tempo lavora contro di te: se le prime 3 notti passano senza attacchi, muori da solo. Esporti e renderti un bersaglio appetibile per i lupi è la tua arma migliore!'
    },
    { 
        id: 'amanti', name: 'Amanti', type: 'unique', faction: 'Villici', icon: '❤️', 
        desc: 'Dormono a turno in una casa. Se attaccati lì muoiono entrambi; a casa vuota sopravvivono!',
        victory: 'Con i Villici, ma devono sopravvivere entrambi fino alla fine.',
        ability: 'Due giocatori legati. Ogni notte scelgono in quale casa rifugiarsi insieme: se i lupi attaccano quella casa muoiono entrambi nel sonno; se attaccano la casa vuota l\'attacco fallisce! Se uno muore al rogo, l\'altro muore di crepacuore.',
        tip: 'Il vostro legame è la vostra forza e debolezza. Difendetevi a vicenda senza farlo capire ai Lupi, altrimenti avranno un bersaglio doppio facilissimo!'
    },
    { 
        id: 'pazzo', name: 'Pazzo', type: 'unique', faction: 'Solo', icon: '🤪', 
        desc: 'Vince immediatamente e da solo se il villaggio lo manda al Rogo!',
        victory: 'Vince da solo e subito se mandato al Rogo dal villaggio. Se muore di notte perde. Se sopravvive fino alla vittoria dei Villici, vince con loro.',
        ability: 'Nessun potere notturno. Il suo scopo è farsi bruciare vivo sulla pira popolare.',
        tip: 'Stai su un filo sottile: se sei troppo sospetto ti capiscono e non ti votano; se sembri troppo buono ti ignorano. Costruisci lentamente il dubbio su di te e poi fatti condannare!'
    },
    { 
        id: 'assassino', name: 'Assassino', type: 'unique', faction: 'Solo', icon: '🔪', 
        desc: 'Vince se indovina e uccide il numero richiesto di ruoli esatti.',
        victory: 'Vince immediatamente e da solo quando raggiunge le kill richieste (2 per 6-8 giocatori, 3 per 9-12, 4 per 13+).',
        ability: 'Ogni notte sceglie una vittima e ne dichiara il ruolo. Se indovina, la uccide e segna 1 punto; se sbaglia, il suo turno è bloccato la notte dopo.',
        tip: 'Non colpire a caso! Osserva attentamente le discussioni diurne, studia le difese e colpisci solo quando hai dedotto ruoli certi. Un errore ti costa un turno intero!'
    }
];

const HUD_ROLE_ORDER = [
    'lupo', 'lupo_alpha', 'assassino', 'veggente', 'medium',
    'dama', 'guardia', 'licantropo', 'pazzo', 'cieco',
    'monaca', 'cappuccetto', 'censuratore', 'appestato',
    'amanti', 'villico'
];

// ==========================================
// 2. LIBRERIE TESTI & ATMOSFERA
// ==========================================
const HOME_LORE_QUOTES = [
    "Il silenzio cala sulla piazza di pietra. Chi tra voi nasconde zanne affilate nel buio?",
    "Le porte del villaggio vengono serrate con catene. Nessuno è al sicuro stanotte...",
    "Un ululato lontano rompe il gelo della notte. La caccia ha inizio...",
    "Fidati delle parole, ma osserva gli sguardi. Il male si nasconde tra gli innocenti.",
    "Le prime luci dell'alba riveleranno chi non vedrà mai più il sole.",
    "La legna della pira è già accatastata. Il villaggio attende il suo colpevole.",
    "I sussurri corrono tra i vicoli deserti. Chi mente con più convinzione sopravviverà.",
    "Non tutti gli occhi chiusi stanno dormendo stanotte..."
];

const HOME_RULE_TIPS = [
    "Sapevi che? L'Appestato, se non viene attaccato entro la Notte 3, muore da solo di malattia.",
    "Sapevi che? Il Veggente scopre se un vivo è Lupo o Non-Lupo, ma non conosce il ruolo specifico.",
    "Sapevi che? Se l'Assassino sbaglia a indovinare un ruolo, il suo turno è bloccato per la notte successiva.",
    "Sapevi che? La Guardia del Corpo salva la vittima e scopre il nome esatto dell'aggressore!",
    "Sapevi che? Il Licantropo inizia come normale Villico e diventa Lupo solo se morso dal branco.",
    "Sapevi che? Gli Amanti dormono a turno in una casa: se i lupi attaccano la casa vuota, falliscono l'attacco!",
    "Sapevi che? Il Pazzo vince immediatamente da solo se il villaggio lo manda al Rogo popolare.",
    "Sapevi che? Il Cieco può confrontare due giocatori per scoprire se appartengono alla stessa fazione (max 3 usi).",
    "Sapevi che? La Monaca Silente può salvare un sospettato dalla condanna al rogo del giorno dopo (max 2 usi).",
    "Sapevi che? Il Censuratore può annullare segretamente 1 voto contro un sospettato durante il rogo.",
    "Sapevi che? Il Lupo Alpha possiede un attacco letale autonomo extra oltre a quello del branco."
];

const NARRATION_MASTER_LIB = {
    dusk: [
        "Il sole scompare dietro le creste montuose. Le porte vengono serrate con pesanti catene: cala la notte, chiudete tutti gli occhi...",
        "Le campane della torre battono i rintocchi della sera. Un silenzio di piombo avvolge la piazza. Chiudete tutti gli occhi...",
        "Un vento gelido spegne le ultime fiaccole. Il buio inghiotte ogni cosa: villici e mostri, chiudete tutti gli occhi...",
        "Le ombre si allungano sui vicoliacci deserti. La caccia notturna ha inizio: chiudete tutti gli occhi...",
        "Il cielo si tinge del colore del sangue antico. Ognuno si rintani nel proprio giaciglio: chiudete tutti gli occhi...",
        "Le bestie cominciano ad affilare gli artigli nel bosco. Il villaggio dorme: chiudete tutti gli occhi...",
        "Le tenebre calano senza pietà sulla vallata. Non osate aprire gli occhi fino al canto del gallo: chiudete tutti gli occhi..."
    ],
    dawnPeace: [
        "Le prime luci dell'alba accarezzano i tetti di pietra. I lupi hanno ululato a vuoto stanotte: nessuno è caduto vittima delle tenebre!",
        "Il canto del gallo risuona nella vallata. Nessun corpo giace in terra: le difese e la provvidenza hanno vegliato sui vivi.",
        "Il villaggio si risveglia tirando un sospiro di sollievo: la notte è trascorsa calma e tutte le case aprono gli scuri senza macchie di sangue.",
        "Una fitta nebbia mattutina si alza dalla piazza, ma tutti i villici escono dalle loro dimore illesi. Nessuna vittima stanotte!",
        "I lupi hanno braccato la preda sbagliata nel buio. L'alba sorge limpida e senza lutto.",
        "Nonostante i rumori sinistri tra gli alberi, la notte non ha mietuto anime. Tutti i respiri sono ancora salvi."
    ],
    dawnSingleDeath: [
        "Le tenebre si diradano lasciando spazio all'orrore. Il villaggio piange la tragica fine di {DEAD}, il cui corpo giace sbranato nella piazza.",
        "L'alba porta con sé un presagio funesto. Il silenzio del mattino è rotto dal ritrovamento dei resti insanguinati di {DEAD}.",
        "Il sole sorge, ma non per tutti. Le zanne della notte hanno reciso l'esistenza di {DEAD}.",
        "Una scia di sangue conduce davanti alla porta di {DEAD}, che non vedrà mai più la luce del giorno.",
        "Gli artigli hanno colpito nel sonno più profondo. {DEAD} è caduto senza poter emettere alcun grido d'aiuto.",
        "Il villaggio si raduna sconvolto: la furia notturna ha strappato via per sempre {DEAD}."
    ],
    dawnMultiDeath: [
        "Una vera carneficina ha bagnato la notte. Il villaggio scopre con raccapriccio i corpi esanimi di {DEAD}!",
        "La notte è stata crudele e famelica oltre ogni misura. I caduti di questa alba nera sono {DEAD}.",
        "Doppio lutto per il villaggio: la terra è ancora calda del sangue di {DEAD}."
    ],
    dawnPlague: [
        "Un lezzo pestilenziale si diffonde nell'aria: la maledizione dell'Appestato ha trascinato nella tomba anche il suo assalitore!"
    ],
    dawnLycan: [
        "Una vibrazione sinistra attraversa la terra: un Licantropo è stato morso e ha completato la sua mutazione nel branco!"
    ],
    rogoCondemn: [
        "Le fiamme si levano alte verso il cielo. Il verdetto del villaggio è compiuto: {NAME} brucia sul rogo!",
        "La folla inferocita trascina {NAME} sulla pira. La giustizia popolare è stata consumata tra le ceneri.",
        "Il fumo nero avvolge la piazza. Il villaggio ha sacrificato {NAME} nella speranza di estirpare il male."
    ],
    rogoReprieve: [
        "Il villaggio ha mormorato ma non ha trovato il coraggio: gli astenuti superano i voti e la pira rimane spenta!",
        "Le accuse si sono disperse nel vento. Nessuno è stato condannato al rogo oggi.",
        "La piazza si svuota nel dubbio più totale: nessun rogo viene acceso per oggi."
    ],
    referendumTieIntro: [
        "Le accuse sono spaccate a metà tra {CANDIDATES}! I due accusati tacciono: tocca al resto del villaggio decidere il loro destino!",
        "Parità assoluta tra i sospettati {CANDIDATES}. Si apre il Referendum di Spareggio: il villaggio è costretto a scegliere chi bruciare!"
    ],
    referendumCondemnIntro: [
        "I voti su {NAME} equivalgono esattamente al numero di chi voleva astenersi! Si apre il Referendum di Condanna: ELIMINARE o GRAZIARE?"
    ]
};

let phraseBags = {};

function getUniqueNarration(category) {
    if (!phraseBags[category] || phraseBags[category].length === 0) {
        phraseBags[category] = cryptoShuffle([...NARRATION_MASTER_LIB[category]]);
    }
    return phraseBags[category].pop();
}

function cryptoShuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const randomBuffer = new Uint32Array(1);
        window.crypto.getRandomValues(randomBuffer);
        const j = randomBuffer[0] % (i + 1);
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

