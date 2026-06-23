// ============================================================================
// DRAFT 7A0 - Lógica Principal (Solo, CPU, Online)
// ============================================================================

(function() {
  const S = {
    mode: null, // 'solo', 'cpu', 'online'
    phase: 0,
    setup: { formation: '4-3-3', style: 'equilibrado' },
    room: { code: null, isHost: false, players: {} },
    draft: {
      slots: [],      // [{ pos: 'POR', x, y }, ...]
      filled: {},     // slotIndex -> { player, rating }
      cards: [],      // cartas actuales tiradas por el dado
      selectedCard: null // índice de la carta seleccionada
    },
    campaign: {
      matches: [],
      currentMatch: 0,
      record: { w: 0, d: 0, l: 0, gf: 0, ga: 0 }
    }
  };

  const FORMATIONS = {
    '4-3-3': [
      {pos:'POR', x:150, y:390},
      {pos:'LI',  x:40,  y:320}, {pos:'DFC', x:110, y:340}, {pos:'DFC', x:190, y:340}, {pos:'LD',  x:260, y:320},
      {pos:'MC',  x:80,  y:210}, {pos:'MCD', x:150, y:250}, {pos:'MC',  x:220, y:210},
      {pos:'EI',  x:60,  y:100}, {pos:'DC',  x:150, y:70},  {pos:'ED',  x:240, y:100}
    ],
    '4-4-2': [
      {pos:'POR', x:150, y:390},
      {pos:'LI',  x:40,  y:320}, {pos:'DFC', x:110, y:340}, {pos:'DFC', x:190, y:340}, {pos:'LD',  x:260, y:320},
      {pos:'MI',  x:50,  y:210}, {pos:'MC',  x:110, y:230}, {pos:'MC',  x:190, y:230}, {pos:'MD',  x:250, y:210},
      {pos:'DC',  x:110, y:80},  {pos:'DC',  x:190, y:80}
    ],
    '3-5-2': [
      {pos:'POR', x:150, y:390},
      {pos:'DFC', x:70,  y:330}, {pos:'DFC', x:150, y:340}, {pos:'DFC', x:230, y:330},
      {pos:'MI',  x:40,  y:210}, {pos:'MCD', x:110, y:250}, {pos:'MCO', x:150, y:170}, {pos:'MCD', x:190, y:250}, {pos:'MD', x:260, y:210},
      {pos:'DC',  x:110, y:80},  {pos:'DC',  x:190, y:80}
    ]
  };

  // Helper para generar ID único de equipo basado en país y un año de mundial
  let historicalTeams = []; // [{ id: 'Brasil 1970', name: 'Brasil', year: 1970, players: [...] }]

  // ── INICIALIZACIÓN ───────────────────────────────────────────────
  function init() {
    bindEvents();
    buildHistoricalTeams();
  }

  function bindEvents() {
    // Phase 0 -> Phase 1
    document.getElementById('btnModeSolo').onclick = () => setMode('solo');
    document.getElementById('btnModeCPU').onclick = () => setMode('cpu');
    document.getElementById('btnModeOnline').onclick = () => setMode('online');

    // Phase 1 Setup
    document.getElementById('btnSetupBack').onclick = () => showPhase(0);
    const diffRadios = document.querySelectorAll('input[name="draftDiff"]');
    diffRadios.forEach(r => r.addEventListener('change', (e) => {
      S.setup.difficulty = e.target.value;
    }));
    document.getElementById('draftFormation').addEventListener('change', (e) => {
      S.setup.formation = e.target.value;
    });

    document.getElementById('btnSetupStart').onclick = () => startDraft();

    // Online actions
    document.getElementById('btnDraftCreateRoom').onclick = createRoom;
    document.getElementById('btnDraftJoinRoom').onclick = joinRoom;
    document.getElementById('btnLobbyBack').onclick = () => showPhase(1);
    document.getElementById('btnLobbyStart').onclick = () => {
      if (S.room.code && window.db) {
        window.db.ref('salas/' + S.room.code).update({ state: 'drafting', setup: S.setup });
      }
    };

    // Phase 3 Draft
    document.getElementById('btnDraftReset').onclick = () => {
      if (confirm("¿Seguro que quieres salir del draft? Perderás el progreso.")) resetDraft();
    };
    document.getElementById('btnRollDice').onclick = rollDice;
    document.getElementById('btnLaunchCampaign').onclick = launchCampaign;

    // Hardcore Swap Events
    document.getElementById('btnSwapNation').onclick = () => swapCondition('nation');
    document.getElementById('btnSwapEra').onclick = () => swapCondition('era');
    
    // Autocomplete
    const input = document.getElementById('draftGuessInput');
    if (input) {
      input.addEventListener('input', (e) => handleAutocomplete(e.target.value));
      input.addEventListener('focus', (e) => handleAutocomplete(e.target.value));
      document.addEventListener('click', (e) => {
        if (e.target !== input) {
          document.getElementById('draftAutocomplete').innerHTML = '';
        }
      });
    }

    // Phase 4 Campaign
    document.getElementById('btnNextMatch').onclick = playNextMatch;
    document.getElementById('btnAutoPlay').onclick = autoPlayCampaign;

    // Phase 5 Results
    document.getElementById('btnShareCard').onclick = shareCard;
    document.getElementById('btnPlayAgain').onclick = resetDraft;
  }

  function buildHistoricalTeams() {
    if (!window.JUGADORES) return;
    const teamsMap = {};
    window.JUGADORES.forEach(p => {
      if (!p.mundiales || !Array.isArray(p.mundiales)) return;
      p.mundiales.forEach(m => {
        const year = m.year;
        const teamId = `${p.seleccion} ${year}`;
        if (!teamsMap[teamId]) teamsMap[teamId] = { name: p.seleccion, year: year, players: [] };
        // Evitar duplicados
        if (!teamsMap[teamId].players.find(x => x.id === p.id)) {
          teamsMap[teamId].players.push({ ...p, rating_for_team: m.media || 80 });
        }
      });
    });
    // Filtrar equipos con al menos 11 jugadores
    historicalTeams = Object.keys(teamsMap)
      .map(k => ({ id: k, ...teamsMap[k] }))
      .filter(t => t.players.length >= 5);
  }

  // ── FLUJO Y FASES ───────────────────────────────────────────────
  function showPhase(pIndex) {
    S.phase = pIndex;
    document.querySelectorAll('.draft-phase').forEach(el => el.classList.add('hidden'));
    const phases = ['draftPhaseMode', 'draftPhaseSetup', 'draftPhaseLobby', 'draftPhaseDraft', 'draftPhaseCampaign', 'draftPhaseResults'];
    document.getElementById(phases[pIndex]).classList.remove('hidden');
  }

  function setMode(mode) {
    S.mode = mode;
    const title = document.getElementById('setupModeTitle');
    const startBtn = document.getElementById('btnSetupStart');
    const onlinePanel = document.getElementById('setupOnlinePanel');
    
    title.textContent = `MODO ${mode.toUpperCase()} — CONFIGURACIÓN`;
    
    if (mode === 'online') {
      startBtn.classList.add('hidden');
      onlinePanel.classList.remove('hidden');
    } else {
      startBtn.classList.remove('hidden');
      onlinePanel.classList.add('hidden');
    }
    showPhase(1);
  }

  window.resetDraft = function() {
    S.draft.filled = {};
    S.draft.cards = [];
    S.draft.selectedCard = null;
    S.campaign.matches = [];
    S.campaign.currentMatch = 0;
    S.campaign.record = { w: 0, d: 0, l: 0, gf: 0, ga: 0 };
    if (S.mode === 'online' && S.room.code) {
      // leave room logic...
    }
    S.room = { code: null, isHost: false, players: {} };
    showPhase(0);
  };

  // ── DRAFT (FASE 3) ──
  function startDraft() {
    S.setup.difficulty = document.querySelector('input[name="draftDiff"]:checked')?.value || 'normal';
    S.setup.formation = document.getElementById('draftFormation').value || '4-3-3';
    S.draft.slots = FORMATIONS[S.setup.formation];
    S.draft.filled = {};
    S.draft.cards = [];
    S.draft.selectedCard = null;
    
    document.getElementById('draftModeChip').textContent = S.mode.toUpperCase();
    document.getElementById('draftTeamName').textContent = "— PULSA EL DADO —";
    document.getElementById('draftCardsList').innerHTML = `<div class="draft-cards-placeholder">Tira el dado para ver jugadores</div>`;
    document.getElementById('btnRollDice').disabled = false;
    document.getElementById('btnLaunchCampaign').classList.add('hidden');
    
    // Toggle UI depending on difficulty
    if (S.setup.difficulty === 'hardcore') {
      document.getElementById('draftNormalUI').classList.add('hidden');
      document.getElementById('draftHardcoreUI').classList.remove('hidden');
      S.draft.swaps = { nation: 3, era: 3 };
      document.getElementById('btnSwapNation').querySelector('.swap-count').textContent = 3;
      document.getElementById('btnSwapEra').querySelector('.swap-count').textContent = 3;
      document.getElementById('btnSwapNation').disabled = false;
      document.getElementById('btnSwapEra').disabled = false;
      S.draft.hardcoreCondition = generateHardcoreCondition();
      updateHardcoreUI();
    } else {
      document.getElementById('draftNormalUI').classList.remove('hidden');
      document.getElementById('draftHardcoreUI').classList.add('hidden');
    }

    updateScoreboard();
    renderPitch();
    showPhase(3);

    if (S.mode === 'cpu') {
      document.getElementById('cpuThinking').classList.remove('hidden');
      // CPU logic placeholder
    } else {
      document.getElementById('cpuThinking').classList.add('hidden');
    }
  }

  function renderPitch() {
    const group = document.getElementById('pitchSlotsGroup');
    group.innerHTML = '';
    S.draft.slots.forEach((slot, i) => {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "pitch-slot-g");
      g.setAttribute("transform", `translate(${slot.x}, ${slot.y})`);
      g.onclick = () => assignPlayerToSlot(i);

      if (S.draft.filled[i]) {
        const p = S.draft.filled[i];
        g.innerHTML = `
          <rect x="-22" y="-22" width="44" height="44" rx="4" class="ps-filled-bg" />
          <text x="0" y="5" class="ps-filled-rating">${p.rating}</text>
          <text x="0" y="18" class="ps-filled-name">${(p.player.apellido || p.player.nombre).substring(0,8)}</text>
          <rect x="-15" y="-30" width="30" height="12" rx="2" fill="#000"/>
          <text x="0" y="-21" class="ps-filled-pos">${slot.pos}</text>
        `;
      } else {
        g.innerHTML = `
          <rect x="-20" y="-25" width="40" height="50" rx="4" class="pitch-slot-rect" />
          <text x="0" y="-8" class="ps-pos">${slot.pos}</text>
          <text x="0" y="15" class="ps-plus">+</text>
        `;
      }
      group.appendChild(g);
    });

    const count = Object.keys(S.draft.filled).length;
    document.getElementById('draftProgressChip').textContent = `${count}/11`;

    if (count === 11) {
      document.getElementById('btnRollDice').disabled = true;
      document.getElementById('btnLaunchCampaign').classList.remove('hidden');
    }
  }

  function rollDice() {
    if (Object.keys(S.draft.filled).length >= 11) return;
    if (historicalTeams.length === 0) return;
    
    // Filtrar equipos que tengan al menos 1 jugador compatible con algun hueco vacio
    const emptySlots = S.draft.slots.map((s,i) => ({...s, i})).filter(s => !S.draft.filled[s.i]);
    const validTeams = historicalTeams.filter(team => {
      return team.players.some(p => emptySlots.some(slot => isPositionCompatible(p.posicion, slot.pos)));
    });
    const pool = validTeams.length > 0 ? validTeams : historicalTeams;

    // Seleccionar equipo aleatorio
    const team = pool[Math.floor(Math.random() * pool.length)];
    document.getElementById('draftTeamName').textContent = team.id.toUpperCase();
    
    // Preparar cartas (máximo 11 aleatorios del equipo)
    const shuffled = [...team.players].sort(() => 0.5 - Math.random());
    S.draft.cards = shuffled.slice(0, 11);
    S.draft.selectedCard = null;
    renderCards();
    highlightEmptySlots();
  }

  function renderCards() {
    const list = document.getElementById('draftCardsList');
    list.innerHTML = '';
    S.draft.cards.forEach((p, i) => {
      const card = document.createElement('div');
      card.className = 'draft-card' + (i === S.draft.selectedCard ? ' selected' : '');
      const rating = p.rating_for_team || 80;
      card.innerHTML = `
        <div class="draft-card-rating text-gold">${rating}</div>
        <div class="draft-card-name">${(p.apellido || p.nombre).substring(0,10)}</div>
        <div class="dci-pos" style="font-size:0.7rem;">${p.posicion || 'MED'}</div>
      `;
      card.onclick = () => {
        S.draft.selectedCard = i;
        renderCards();
        highlightEmptySlots(p.posicion);
      };
      list.appendChild(card);
    });
  }

  function isPositionCompatible(pPos, sPos) {
    if (!pPos || !sPos) return true;
    if (pPos === sPos) return true;
    if (sPos === 'MCO' && (pPos === 'MC' || pPos === 'MP')) return true;
    if (sPos === 'MC' && (pPos === 'MCO' || pPos === 'MCD')) return true;
    if (sPos === 'MCD' && pPos === 'MC') return true;
    if (sPos === 'LD' && (pPos === 'CAD' || pPos === 'MD')) return true;
    if (sPos === 'LI' && (pPos === 'CAI' || pPos === 'MI')) return true;
    if (sPos === 'MI' && (pPos === 'EI' || pPos === 'LI' || pPos === 'MC')) return true;
    if (sPos === 'MD' && (pPos === 'ED' || pPos === 'LD' || pPos === 'MC')) return true;
    if (sPos === 'ED' && (pPos === 'MD' || pPos === 'SD' || pPos === 'DC')) return true;
    if (sPos === 'EI' && (pPos === 'MI' || pPos === 'SD' || pPos === 'DC')) return true;
    if (sPos === 'DC' && (pPos === 'SD' || pPos === 'ED' || pPos === 'EI')) return true;
    if (sPos === 'DFC' && (pPos === 'LD' || pPos === 'LI')) return true; // Flexible defense
    return false;
  }

  function highlightEmptySlots(playerPos = null) {
    const group = document.getElementById('pitchSlotsGroup');
    Array.from(group.children).forEach((g, i) => {
      if (!S.draft.filled[i] && S.draft.selectedCard !== null) {
        if (playerPos && !isPositionCompatible(playerPos, S.draft.slots[i].pos)) {
          g.classList.remove('highlight');
        } else {
          g.classList.add('highlight');
        }
      } else {
        g.classList.remove('highlight');
      }
    });
  }

  function assignPlayerToSlot(slotIndex) {
    if (S.draft.filled[slotIndex]) return; // Ya lleno

    let p = null, rating = 80;

    // Flujo normal (Dado)
    if (S.setup.difficulty !== 'hardcore') {
      if (S.draft.selectedCard === null) return;
      p = S.draft.cards[S.draft.selectedCard];
      rating = p.rating_for_team || 80;
      
      const slotPos = S.draft.slots[slotIndex].pos;
      if (!isPositionCompatible(p.posicion, slotPos)) {
         alert(`Posición incompatible: ${p.posicion} no encaja en ${slotPos}`);
         return;
      }
      
      const isAlreadySelected = Object.values(S.draft.filled).some(f => f.player.id === p.id);
      if (isAlreadySelected) {
         alert("¡Ya has seleccionado a este jugador en tu XI!");
         return;
      }
      
      // Limpiar tirada después de 1 selección
      S.draft.cards = [];
      S.draft.selectedCard = null;
      document.getElementById('draftTeamName').textContent = "— TIRAR DADO —";
    } 
    // Flujo Hardcore
    else {
      if (!S.draft.selectedHardcorePlayer) {
        alert("Primero busca y selecciona un jugador que cumpla las condiciones.");
        return;
      }
      p = S.draft.selectedHardcorePlayer;
      rating = window.calculateRating ? window.calculateRating(p) : 80;
      const slotPos = S.draft.slots[slotIndex].pos;
      if (!isPositionCompatible(p.posicion, slotPos)) {
         alert(`Posición incompatible: ${p.posicion} no encaja en ${slotPos}`);
         return;
      }
      
      const isAlreadySelectedHardcore = Object.values(S.draft.filled).some(f => f.player.id === p.id);
      if (isAlreadySelectedHardcore) {
         alert("¡Ya has seleccionado a este jugador en tu XI!");
         return;
      }
      S.draft.selectedHardcorePlayer = null;
      document.getElementById('draftGuessInput').value = "";
      S.draft.hardcoreCondition = generateHardcoreCondition();
      updateHardcoreUI();
    }
    
    S.draft.filled[slotIndex] = { player: p, rating: rating };
    renderCards();
    renderPitch();
    updateScoreboard();

    if (S.mode === 'online' && S.room.code) {
      window.db.ref(`salas/${S.room.code}/players/${window.playerId}/draft`).set(S.draft.filled);
    }
  }

  // ── LÓGICA HARDCORE ──
  const NATIONS = ['Argentina', 'Brasil', 'Francia', 'Alemania', 'Italia', 'España', 'Inglaterra', 'Países Bajos', 'Portugal', 'Uruguay'];
  const ERAS = [
    { label: 'Años 30-50', min: 1930, max: 1958 },
    { label: 'Años 60-70', min: 1960, max: 1978 },
    { label: 'Años 80-90', min: 1980, max: 1998 },
    { label: 'Años 2000s', min: 2000, max: 2010 },
    { label: 'Actualidad', min: 2014, max: 2026 }
  ];

  function generateHardcoreCondition() {
    return {
      nation: NATIONS[Math.floor(Math.random() * NATIONS.length)],
      era: ERAS[Math.floor(Math.random() * ERAS.length)]
    };
  }

  function updateHardcoreUI() {
    const c = S.draft.hardcoreCondition;
    if(c) {
      document.getElementById('hcNationChip').textContent = `🌍 ${c.nation}`;
      document.getElementById('hcEraChip').textContent = `📅 ${c.era.label}`;
    }
    document.getElementById('draftError').classList.add('hidden');
  }

  function swapCondition(type) {
    if (S.draft.swaps[type] > 0) {
      S.draft.swaps[type]--;
      const btn = type === 'nation' ? document.getElementById('btnSwapNation') : document.getElementById('btnSwapEra');
      btn.querySelector('.swap-count').textContent = S.draft.swaps[type];
      
      if (type === 'nation') S.draft.hardcoreCondition.nation = NATIONS[Math.floor(Math.random() * NATIONS.length)];
      else S.draft.hardcoreCondition.era = ERAS[Math.floor(Math.random() * ERAS.length)];
      
      updateHardcoreUI();
      if (S.draft.swaps[type] === 0) btn.disabled = true;
    }
  }

  function handleAutocomplete(query) {
    const box = document.getElementById('draftAutocomplete');
    box.innerHTML = '';
    if (query.length < 2) return;
    
    if (!window.JUGADORES) return;
    const matches = window.JUGADORES.filter(p => {
      const nm = (p.nombre_completo || '').toLowerCase() + " " + (p.apellido || '').toLowerCase();
      return nm.includes(query.toLowerCase());
    }).slice(0, 5);

    matches.forEach(p => {
      const div = document.createElement('div');
      div.className = 'autocomplete-item';
      div.innerHTML = `${p.bandera} <b>${p.nombre} ${p.apellido}</b> <span class="text-muted">(${p.posicion})</span>`;
      div.onclick = () => selectHardcoreGuess(p);
      box.appendChild(div);
    });
  }

  function checkHardcoreConditions(p) {
    const c = S.draft.hardcoreCondition;
    if (!c) return true;
    
    // Check Nation
    if (p.seleccion !== c.nation) return false;
    
    // Check Era
    if (p.mundiales && Array.isArray(p.mundiales)) {
      const inEra = p.mundiales.some(m => m.year >= c.era.min && m.year <= c.era.max);
      if (!inEra) return false;
    }
    return true;
  }

  function selectHardcoreGuess(p) {
    document.getElementById('draftAutocomplete').innerHTML = '';
    document.getElementById('draftGuessInput').value = `${p.nombre} ${p.apellido}`;
    
    if (checkHardcoreConditions(p)) {
      document.getElementById('draftError').classList.add('hidden');
      S.draft.selectedHardcorePlayer = p;
      // Iluminar huecos compatibles
      highlightEmptySlots(p.posicion);
    } else {
      document.getElementById('draftError').classList.remove('hidden');
      S.draft.selectedHardcorePlayer = null;
    }
  }

  function updateScoreboard() {
    const filled = Object.values(S.draft.filled);
    if (filled.length === 0) {
      document.getElementById('atkNum').textContent = '--';
      document.getElementById('defNum').textContent = '--';
      document.getElementById('ovrNum').textContent = '--';
      if (document.getElementById('atkBar')) document.getElementById('atkBar').style.width = '0%';
      if (document.getElementById('defBar')) document.getElementById('defBar').style.width = '0%';
      return;
    }

    let atkSum = 0, defSum = 0, atkC = 0, defC = 0;
    filled.forEach(f => {
      const pos = f.player.posicion || '';
      if (pos.includes('DC') || pos.includes('ED') || pos.includes('EI') || pos.includes('MC') || pos.includes('MD')) {
        atkSum += f.rating; atkC++;
      }
      if (pos.includes('DF') || pos.includes('LI') || pos.includes('LD') || pos.includes('POR') || pos.includes('MCD')) {
        defSum += f.rating; defC++;
      }
    });

    const atkAvg = atkC > 0 ? Math.round(atkSum / atkC) : 0;
    const defAvg = defC > 0 ? Math.round(defSum / defC) : 0;
    const ovrAvg = Math.round(filled.reduce((sum, f) => sum + f.rating, 0) / filled.length);

    document.getElementById('atkNum').textContent = atkAvg || '--';
    document.getElementById('defNum').textContent = defAvg || '--';
    document.getElementById('ovrNum').textContent = ovrAvg;
    if (document.getElementById('atkBar')) document.getElementById('atkBar').style.width = `${atkAvg}%`;
    if (document.getElementById('defBar')) document.getElementById('defBar').style.width = `${defAvg}%`;
  }

  // ── CAMPAÑA (FASE 4) ─────────────────────────────────────────────
  function launchCampaign() {
    if (S.mode === 'online') {
      alert("El torneo online se generará cuando todos terminen.");
      return;
    }
    
    // Generar partidos contra la máquina
    S.campaign.matches = [];
    S.campaign.currentMatch = 0;
    S.campaign.record = { w: 0, d: 0, l: 0, gf: 0, ga: 0 };
    
    for(let i=0; i<3; i++) {
      const opp = historicalTeams[Math.floor(Math.random() * historicalTeams.length)];
      S.campaign.matches.push({
        home: 'TU EQUIPO',
        away: opp.id,
        played: false,
        scoreH: 0, scoreA: 0,
        scorersH: [], scorersA: []
      });
    }
    
    document.getElementById('campaignOVR').textContent = document.getElementById('ovrNum').textContent;
    renderCampaign();
    showPhase(4);
  }

  function renderCampaign() {
    const list = document.getElementById('draftMatchesList');
    list.innerHTML = '';
    
    S.campaign.matches.forEach((m, i) => {
      const row = document.createElement('div');
      row.className = 'draft-match-row';
      
      let resBadge = '';
      if (m.played) {
        if (m.scoreH > m.scoreA) resBadge = '<span class="dm-badge W">V</span>';
        else if (m.scoreH === m.scoreA) resBadge = '<span class="dm-badge D">E</span>';
        else resBadge = '<span class="dm-badge L">D</span>';
      }

      const scoreDisplay = m.played ? `${m.scoreH} - ${m.scoreA}` : 'VS';
      
      row.innerHTML = `
        <div class="dm-header" onclick="this.nextElementSibling.classList.toggle('hidden')">
          ${resBadge}
          <div class="dm-team home">${m.home}</div>
          <div class="dm-score">${scoreDisplay}</div>
          <div class="dm-team away">${m.away}</div>
        </div>
        <div class="dm-details hidden">
          <div class="dmd-home">${m.scorersH.join('<br>') || '-'}</div>
          <div class="dmd-away">${m.scorersA.join('<br>') || '-'}</div>
        </div>
      `;
      list.appendChild(row);
    });

    const r = S.campaign.record;
    document.getElementById('campaignRecord').textContent = `${r.w}V ${r.d}E ${r.l}D`;

    // Si terminaron todos los partidos
    if (S.campaign.currentMatch >= S.campaign.matches.length) {
      document.getElementById('btnNextMatch').disabled = true;
      document.getElementById('btnAutoPlay').disabled = true;
    }
  }

  function evaluateCampaignProgress() {
    if (S.campaign.currentMatch === 3) {
      const pts = S.campaign.record.w * 3 + S.campaign.record.d;
      if (pts >= 4) {
         alert("¡Has clasificado a Octavos de Final!");
         addKnockoutMatch('Octavos');
      } else {
         alert("Eliminado en Fase de Grupos... (Mínimo 4 puntos)");
         setTimeout(() => showResults(), 1000);
      }
    } else if (S.campaign.currentMatch === 4) {
      if (S.campaign.matches[3].scoreH > S.campaign.matches[3].scoreA) {
         alert("¡Has clasificado a Cuartos de Final!");
         addKnockoutMatch('Cuartos');
      } else {
         alert("Eliminado en Octavos de Final...");
         setTimeout(() => showResults(), 1000);
      }
    } else if (S.campaign.currentMatch === 5) {
      if (S.campaign.matches[4].scoreH > S.campaign.matches[4].scoreA) {
         alert("¡Has clasificado a Semifinales!");
         addKnockoutMatch('Semis');
      } else {
         alert("Eliminado en Cuartos de Final...");
         setTimeout(() => showResults(), 1000);
      }
    } else if (S.campaign.currentMatch === 6) {
      if (S.campaign.matches[5].scoreH > S.campaign.matches[5].scoreA) {
         alert("¡Has clasificado a la GRAN FINAL!");
         addKnockoutMatch('Final');
      } else {
         alert("Eliminado en Semifinales...");
         setTimeout(() => showResults(), 1000);
      }
    } else if (S.campaign.currentMatch === 7) {
      if (S.campaign.matches[6].scoreH > S.campaign.matches[6].scoreA) {
         alert("¡🏆 CAMPEÓN DEL MUNDO 🏆!");
      } else {
         alert("Perdiste la Final...");
      }
      setTimeout(() => showResults(), 1000);
    }
  }

  function addKnockoutMatch(stageName) {
      const opp = historicalTeams[Math.floor(Math.random() * historicalTeams.length)];
      S.campaign.matches.push({
        home: 'TU EQUIPO',
        away: opp.id + ' (' + stageName + ')',
        played: false,
        scoreH: 0, scoreA: 0,
        scorersH: [], scorersA: [],
        isKnockout: true
      });
      renderCampaign();
      document.getElementById('btnNextMatch').disabled = false;
      document.getElementById('btnAutoPlay').disabled = false;
  }

  function playNextMatch() {
    if (S.campaign.currentMatch >= S.campaign.matches.length) return;
    
    const m = S.campaign.matches[S.campaign.currentMatch];
    
    // Simulación simple basada en media general
    const myOVR = parseInt(document.getElementById('ovrNum').textContent) || 80;
    const oppOVR = 80 + Math.floor(Math.random() * 10); // Enemigo random entre 80-90
    
    // Goles base aleatorios
    m.scoreH = Math.floor(Math.random() * 4) + (myOVR > oppOVR ? 1 : 0);
    m.scoreA = Math.floor(Math.random() * 4) + (oppOVR > myOVR ? 1 : 0);
    
    // Asignar goleadores de nuestro equipo (de los atacantes)
    const misJugadores = Object.values(S.draft.filled).map(f => f.player.apellido || f.player.nombre);
    for(let i=0; i<m.scoreH; i++) {
      const min = Math.floor(Math.random() * 90) + 1;
      const jug = misJugadores[Math.floor(Math.random() * misJugadores.length)];
      m.scorersH.push(`${min}' ${jug}`);
    }
    // Goleadores rivales genéricos
    for(let i=0; i<m.scoreA; i++) {
      const min = Math.floor(Math.random() * 90) + 1;
      m.scorersA.push(`${min}' Rival`);
    }

    // Resolucion de empates en eliminatorias
    if (m.isKnockout && m.scoreH === m.scoreA) {
       const penH = Math.floor(Math.random() * 5) + 3; // 3 to 7
       let penA = Math.floor(Math.random() * 5) + 3;
       if (penH === penA) penA = penH > 3 ? penH - 1 : penH + 1; // desempate
       m.scorersH.push(`(Pen: ${penH})`);
       m.scorersA.push(`(Pen: ${penA})`);
       if (penH > penA) {
          m.scoreH++; // para que cuente como victoria
       } else {
          m.scoreA++;
       }
    }

    m.played = true;
    
    const r = S.campaign.record;
    r.gf += m.scoreH;
    r.ga += m.scoreA;
    if (m.scoreH > m.scoreA) r.w++;
    else if (m.scoreH === m.scoreA) r.d++;
    else r.l++;

    S.campaign.currentMatch++;
    renderCampaign();

    if (S.campaign.currentMatch === S.campaign.matches.length) {
       setTimeout(() => evaluateCampaignProgress(), 500);
    }
  }

  function autoPlayCampaign() {
    while(S.campaign.currentMatch < S.campaign.matches.length) {
      playNextMatch();
    }
  }

  // ── RESULTADOS Y EXPORTACIÓN (FASE 5) ────────────────────────────
  function showResults() {
    const r = S.campaign.record;
    document.getElementById('resWins').textContent = r.w;
    document.getElementById('resGF').textContent = r.gf;
    document.getElementById('resGA').textContent = r.ga;

    const ovr = document.getElementById('ovrNum').textContent;
    
    // Construir la tarjeta
    let listHTML = '';
    const filled = Object.values(S.draft.filled);
    filled.forEach(f => {
      listHTML += `
        <div class="dtc-row">
          <div class="dtc-pos">${f.player.posicion || 'MED'}</div>
          <div class="dtc-name">${f.player.apellido || f.player.nombre}</div>
          <div class="dtc-rating">${f.rating}</div>
        </div>
      `;
    });

    document.getElementById('teamCard').innerHTML = `
      <div class="dtc-header">
        <div class="dtc-title">TU XI HISTÓRICO</div>
        <div class="dtc-ovr">MEDIA: ${ovr} | FORM: ${S.setup.formation}</div>
        <div>RECORD: ${r.w}V - ${r.d}E - ${r.l}D</div>
      </div>
      <div class="dtc-list">
        ${listHTML}
      </div>
    `;

    showPhase(5);
  }

  function shareCard() {
    const card = document.getElementById('teamCard');
    if (!window.html2canvas) {
      alert("Error: html2canvas no está cargado.");
      return;
    }
    
    // Ocultar bordes para la captura
    const btn = document.getElementById('btnShareCard');
    btn.textContent = "GENERANDO...";
    
    window.html2canvas(card, { backgroundColor: '#fff' }).then(canvas => {
      const link = document.createElement('a');
      link.download = 'Mundiadle_7A0_Team.png';
      link.href = canvas.toDataURL();
      link.click();
      btn.textContent = "📸 COMPARTIR";
    }).catch(err => {
      console.error(err);
      btn.textContent = "ERROR";
    });
  }

  // ── FIREBASE (MULTI-PLAYER LOBBY) ───────────────────────────────
  function createRoom() {
    if (!window.db) return alert("Firebase no está configurado.");
    const code = Math.random().toString(36).substring(2, 6).toUpperCase();
    S.room.code = code;
    S.room.isHost = true;
    window.playerId = "P" + Math.floor(Math.random()*10000);
    
    window.db.ref('salas/' + code).set({
      state: 'lobby',
      host: window.playerId,
      players: {
        [window.playerId]: { name: 'Host', ready: false }
      }
    });

    listenRoom();
    showPhase(2);
  }

  function joinRoom() {
    if (!window.db) return alert("Firebase no está configurado.");
    const code = document.getElementById('roomCodeInput').value.toUpperCase();
    if (code.length !== 4) return alert("El código debe tener 4 letras.");
    
    window.db.ref('salas/' + code).once('value', snap => {
      if (!snap.exists()) return alert("La sala no existe.");
      S.room.code = code;
      S.room.isHost = false;
      window.playerId = "P" + Math.floor(Math.random()*10000);
      
      window.db.ref(`salas/${code}/players/${window.playerId}`).set({ name: 'Jugador', ready: false });
      listenRoom();
      showPhase(2);
    });
  }

  function listenRoom() {
    document.getElementById('lobbyRoomCode').textContent = S.room.code;
    
    window.db.ref('salas/' + S.room.code).on('value', snap => {
      const data = snap.val();
      if (!data) return;
      
      // Update players list
      const pList = document.getElementById('lobbyPlayersList');
      pList.innerHTML = '';
      const pKeys = Object.keys(data.players || {});
      pKeys.forEach((k, i) => {
        pList.innerHTML += `<div class="draft-lobby-player-row">Jugador ${i+1} ${k===data.host?'👑':''}</div>`;
      });

      if (S.room.isHost && pKeys.length > 1) {
        document.getElementById('btnLobbyStart').classList.remove('hidden');
      }

      if (data.state === 'drafting' && S.phase === 2) {
        // El host inició
        S.setup = data.setup || S.setup;
        document.getElementById('draftOnlineStatus').classList.remove('hidden');
        document.getElementById('draftOnlineRoomCode').textContent = `SALA: ${S.room.code}`;
        startDraft();
      }
    });
  }

  // Inicializar al cargar la página
  window.addEventListener('DOMContentLoaded', init);

})();
