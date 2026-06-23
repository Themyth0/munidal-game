/* Lógica para ¿Quién Soy? Multijugador Online (Firebase) */

document.addEventListener('DOMContentLoaded', () => {
    // Si Firebase no está configurado correctamente, simulamos de forma local para demostración.
    let isMock = false;
    if (typeof window.db === 'undefined' || window.db === null) {
        isMock = true;
        console.warn('⚠️ Firebase no disponible. Modo simulado activado.');
    } else {
        console.log('✅ Multijugador: Firebase disponible, modo online activo.');
    }

    const playersDB = window.JUGADORES || [];
    
    // UI Elements - Lobby
    const lobby = document.getElementById('qsLobby');
    const waitingRoom = document.getElementById('qsWaitingRoom');
    const gameBoard = document.getElementById('qsGame');
    
    const inputName = document.getElementById('qsPlayerName');
    const inputCode = document.getElementById('qsRoomCode');
    const btnCreate = document.getElementById('btnCreateRoom');
    const btnJoin = document.getElementById('btnJoinRoom');
    
    // UI Elements - Waiting Room
    const displayCode = document.getElementById('displayRoomCode');
    const playerCount = document.getElementById('playerCount');
    const playerList = document.getElementById('qsPlayerList');
    const hostControls = document.getElementById('qsHostControls');
    const waitingMsg = document.getElementById('qsWaitingMsg');
    const btnStart = document.getElementById('btnStartMultiplayer');
    const diffSelect = document.getElementById('qsDiff');
    const modeSelect = document.getElementById('qsPickerMode');
    const qsDecade = document.getElementById('qsDecade');
    const qsChoosingPhase = document.getElementById('qsChoosingPhase');
    const qsChoosingInput = document.getElementById('qsChoosingInput');
    const qsChoosingAutocomplete = document.getElementById('qsChoosingAutocomplete');
    const qsChoosingStatus = document.getElementById('qsChoosingStatus');

    // UI Elements - Game
    const roundNum = document.getElementById('qsRoundNum');
    const timerDisplay = document.getElementById('qsTimer');
    const hangmanName = document.getElementById('qsHangmanName');
    const hint1 = document.getElementById('qsHint1');
    const hint2 = document.getElementById('qsHint2');
    const powerupsLeft = document.getElementById('qsPowerupsLeft');
    const btnsPowerup = document.querySelectorAll('.btn-powerup');
    const guessInput = document.getElementById('qsGuessInput');
    const autocompleteBox = document.getElementById('qsAutocomplete');
    const attemptsDisplay = document.getElementById('qsMyAttempts');
    const leaderboard = document.getElementById('qsLeaderboard');
    const btnNextRoundQs = document.getElementById('btnNextRoundQs');

    // State
    let roomRef = null;
    let roomCode = null;
    let myId = null;
    let isHost = false;
    let localScores = {}; // Track scores locally for mock mode

    const MAX_ROUNDS = 6;
    
    let targetPlayer = null;
    let myAttempts = 5;
    let myPowerups = 3;
    let timerInterval = null;
    let currentQsMode = 'online'; // local, online
    let currentRoomMode = null;    // machine, daily, players
    let roundTimeLeft = 60; // track for scoring

    // ── Reto Diario: una sola partida por día ──────────────────────────────
    function getDailyKey() {
        return 'mundiadle_qs_daily_' + new Date().toISOString().split('T')[0];
    }
    function isDailyPlayed() {
        return localStorage.getItem(getDailyKey()) !== null;
    }
    function markDailyPlayed(win) {
        localStorage.setItem(getDailyKey(), JSON.stringify({ win, ts: Date.now() }));
    }
    function showDailyAlreadyPlayed() {
        const data = JSON.parse(localStorage.getItem(getDailyKey()) || '{}');
        const nextMidnight = new Date();
        nextMidnight.setHours(24, 0, 0, 0);
        const hoursLeft = Math.ceil((nextMidnight - Date.now()) / 3600000);
        const msg = data.win
            ? `✅ ¡Ya jugaste el Reto Diario de hoy y acertaste! Vuelve en ${hoursLeft}h para el siguiente reto.`
            : `❌ Ya jugaste el Reto Diario de hoy. Vuelve en ${hoursLeft}h para intentarlo de nuevo.`;
        alert(msg);
    }
    // ──────────────────────────────────────────────────────────────────────

    window.resetQuienSoy = function() {
        clearInterval(timerInterval);
        gameBoard.classList.add('hidden');
        waitingRoom.classList.add('hidden');
        qsChoosingPhase.classList.add('hidden');
        lobby.classList.remove('hidden');
        currentQsMode = 'online';
        localScores = {};
    };
    
    function generateRoomCode() {
        return Math.random().toString(36).substring(2, 8).toUpperCase();
    }

    function initMockMultiplayer() {
        // Simulación sencilla si no hay Firebase (Solo local)
        myId = 'player1';
        roomCode = 'MOCK26';
        isHost = true;
        
        displayCode.textContent = roomCode;
        playerList.innerHTML = `<li>${inputName.value || 'Jugador'} (Tú)</li>`;
        
        lobby.classList.add('hidden');
        waitingRoom.classList.remove('hidden');
        hostControls.classList.remove('hidden');
        waitingMsg.classList.add('hidden');
    }

    const btnLocal = document.getElementById('btnPlayLocal');
    if(btnLocal) {
        btnLocal.addEventListener('click', () => {
            currentQsMode = 'local';
            isMock = true; 
            lobby.classList.add('hidden');
            waitingRoom.classList.remove('hidden');
            hostControls.classList.remove('hidden');
            waitingMsg.classList.add('hidden');
            displayCode.textContent = "LOCAL";
            playerList.innerHTML = `<li>${inputName.value || 'Jugador'} (Tú)</li>`;
        });
    }

    btnCreate.addEventListener('click', () => {
        const name = inputName.value.trim() || 'Jugador 1';
        if (isMock) {
            initMockMultiplayer();
            return;
        }

        roomCode = generateRoomCode();
        myId = window.db.ref().push().key; // Generate random ID
        isHost = true;
        
        roomRef = window.db.ref('rooms/' + roomCode);
        roomRef.set({
            status: 'waiting',
            config: { diff: 'normal', mode: 'machine' },
            players: {
                [myId]: { name: name, score: 0, isHost: true }
            }
        });

        setupRoomListeners();
        
        displayCode.textContent = roomCode;
        lobby.classList.add('hidden');
        waitingRoom.classList.remove('hidden');
        hostControls.classList.remove('hidden');
        waitingMsg.classList.add('hidden');
    });

    btnJoin.addEventListener('click', () => {
        const name = inputName.value.trim() || 'Jugador X';
        const code = inputCode.value.trim().toUpperCase();
        if (!code) return;

        if (isMock) {
            alert("El modo online real requiere configurar Firebase. Usando modo simulado.");
            return;
        }

        roomRef = window.db.ref('rooms/' + code);
        roomRef.once('value', snapshot => {
            if (snapshot.exists()) {
                const roomData = snapshot.val();
                if (roomData.status !== 'waiting') {
                    alert("La partida ya ha comenzado");
                    return;
                }
                if (Object.keys(roomData.players || {}).length >= 6) {
                    alert("La sala está llena (Máximo 6)");
                    return;
                }

                // Bloquear unirse a sala de Reto Diario si ya se jugó hoy
                const roomMode = (roomData.config || {}).mode;
                if (roomMode === 'daily' && isDailyPlayed()) {
                    showDailyAlreadyPlayed();
                    return;
                }

                roomCode = code;
                myId = window.db.ref().push().key;
                isHost = false;

                roomRef.child('players/' + myId).set({ name: name, score: 0, isHost: false });
                setupRoomListeners();

                displayCode.textContent = roomCode;
                lobby.classList.add('hidden');
                waitingRoom.classList.remove('hidden');
            } else {
                alert("Sala no encontrada");
            }
        });
    });

    function setupRoomListeners() {
        if (isMock) return;

        // Listen for players joining/leaving
        roomRef.child('players').on('value', snapshot => {
            const players = snapshot.val() || {};
            playerCount.textContent = Object.keys(players).length;
            playerList.innerHTML = '';
            for (let id in players) {
                const p = players[id];
                const li = document.createElement('li');
                li.textContent = `${p.name} ${id === myId ? '(Tú)' : ''} ${p.isHost ? '👑' : ''}`;
                playerList.appendChild(li);
            }
        });

        // Listen for game start
        roomRef.child('status').on('value', snapshot => {
            const status = snapshot.val();
            if (status === 'choosing') {
                startChoosingPhase();
            } else if (status === 'playing') {
                startGame();
            }
        });

        // Listen for events (fog, minus)
        roomRef.child('events').on('child_added', snapshot => {
            const event = snapshot.val();
            if (event && event.sourceId !== myId) {
                if (event.type === 'fog') {
                    const gameDiv = document.getElementById('qsGame');
                    gameDiv.style.filter = 'blur(8px)';
                    gameDiv.style.pointerEvents = 'none';
                    setTimeout(() => {
                        gameDiv.style.filter = 'none';
                        gameDiv.style.pointerEvents = 'auto';
                    }, 20000);
                } else if (event.type === 'minus') {
                    if (myAttempts > 0) {
                        myAttempts--;
                        attemptsDisplay.textContent = myAttempts;
                        if (myAttempts <= 0) endRound(false);
                    }
                }
            }
        });
    }

    btnStart.addEventListener('click', () => {
        if (isMock) {
            startGameMock();
            return;
        }
        const mode = modeSelect.value;
        const config = { diff: diffSelect.value, mode: mode, decade: qsDecade.value };

        // Bloquear Reto Diario si ya se jugó hoy
        if (mode === 'daily' && isDailyPlayed()) {
            showDailyAlreadyPlayed();
            return;
        }

        if (mode === 'players') {
            // Modo híbrido: cada jugador elige 1, la máquina completa las rondas restantes
            roomRef.update({
                'config': config,
                'status': 'choosing',
                'round': 1
            });
        } else {
            // Máquina o Diario: elige directamente sin fase de elección
            roomRef.update({
                'config': config,
                'status': 'playing',
                'round': 1,
                'state': selectNewTarget(config.diff, config.mode, config.decade)
            });
        }
    });

    function selectNewTarget(diff, mode, decade = 'all', choices = null, round = 1) {
        let pool = playersDB;

        if (decade && decade !== 'all') {
            pool = pool.filter(p => {
                const year = parseInt(p.debut_mundial);
                if (decade === '2000') return year >= 2002;
                if (decade === '1980') return year >= 1982 && year < 2002;
                if (decade === 'classic') return year <= 1978;
                return true;
            });
            if (pool.length === 0) pool = playersDB;
        }

        // Modo híbrido: las primeras N rondas usan elecciones de jugadores,
        // las rondas restantes las elige la máquina aleatoriamente
        if (mode === 'players' && choices) {
            const choiceIds = Object.values(choices);
            if (round <= choiceIds.length) {
                // Ronda dentro del rango de elecciones de jugadores
                const targetId = choiceIds[round - 1];
                return {
                    targetId: targetId,
                    startTime: Date.now(),
                    endTime: Date.now() + 60000,
                    isPlayerChoice: true,
                    choiceRound: round
                };
            }
            // Si la ronda supera el número de jugadores → máquina elige aleatoriamente
            console.log(`Ronda ${round}: ${choiceIds.length} elecciones agotadas, la máquina elige.`);
        }

        // Selección por máquina
        if (diff === 'normal') {
            pool = pool.filter(p => p.mundiales_ganados > 0 || p.famoso);
            if (pool.length === 0) pool = playersDB;
        }

        const p = pool[Math.floor(Math.random() * pool.length)] || playersDB[0];

        return {
            targetId: p.id,
            startTime: Date.now(),
            endTime: Date.now() + 60000,
            isPlayerChoice: false
        };
    }

    function startChoosingPhase() {
        waitingRoom.classList.add('hidden');
        qsChoosingPhase.classList.remove('hidden');

        // Actualizar texto para indicar la mecánica híbrida
        const choosingDesc = qsChoosingPhase.querySelector('p');
        if (choosingDesc) {
            choosingDesc.innerHTML = 'Elige al jugador que los demás deberán adivinar.<br><span style="font-size:0.85rem;color:var(--text-muted);">🤖 La máquina completará las rondas restantes automáticamente.</span>';
        }

        // Limpiar listener anterior para evitar duplicados
        const newInput = qsChoosingInput.cloneNode(true);
        qsChoosingInput.parentNode.replaceChild(newInput, qsChoosingInput);
        const activeInput = document.getElementById('qsChoosingInput');

        activeInput.addEventListener('input', () => {
            const val = activeInput.value.toLowerCase().trim();
            qsChoosingAutocomplete.innerHTML = '';
            if (val.length < 2) return;

            const matches = playersDB.filter(p => p.nombre_completo.toLowerCase().includes(val)).slice(0, 5);
            matches.forEach(p => {
                const div = document.createElement('div');
                div.className = 'autocomplete-item';
                div.innerHTML = `${p.bandera} ${p.nombre_completo}`;
                div.addEventListener('click', () => {
                    qsChoosingAutocomplete.innerHTML = '';
                    activeInput.value = p.nombre_completo;
                    activeInput.disabled = true;
                    qsChoosingStatus.textContent = `✅ Has elegido a ${p.nombre_completo}. Esperando a los demás...`;
                    qsChoosingStatus.style.color = 'var(--green)';
                    roomRef.child('playerChoices/' + myId).set(p.id);
                });
                qsChoosingAutocomplete.appendChild(div);
            });
        });

        if (isHost) {
            // Mostrar progreso de elecciones en tiempo real
            roomRef.child('playerChoices').on('value', snap => {
                const choices = snap.val() || {};
                roomRef.child('players').once('value', pSnap => {
                    const numPlayers = Object.keys(pSnap.val() || {}).length;
                    const numChosen = Object.keys(choices).length;

                    // Actualizar estado para todos (via Firebase status msg si quisiéramos, aquí solo host)
                    if (numChosen < numPlayers) {
                        console.log(`Esperando elecciones: ${numChosen}/${numPlayers}`);
                    }

                    if (numChosen === numPlayers && numPlayers > 0) {
                        roomRef.child('config').once('value', cSnap => {
                            const config = cSnap.val();
                            // Guardar también el número de elecciones en config para las rondas futuras
                            roomRef.update({
                                'config/numPlayerChoices': numPlayers,
                                'status': 'playing',
                                'state': selectNewTarget(config.diff, 'players', config.decade, choices, 1)
                            });
                        });
                    }
                });
            });
        }
    }

    function startGameMock() {
        currentRoomMode = modeSelect.value;

        // Reto Diario en modo local: bloquear si ya se jugó
        if (currentRoomMode === 'daily' && isDailyPlayed()) {
            showDailyAlreadyPlayed();
            return;
        }

        waitingRoom.classList.add('hidden');
        gameBoard.classList.remove('hidden');
        btnNextRoundQs.classList.add('hidden');
        document.getElementById('qsRoundNum').textContent = 1;
        
        const state = selectNewTarget(diffSelect.value, currentRoomMode, qsDecade.value);
        targetPlayer = playersDB.find(p => p.id === state.targetId);
        if (!localScores[inputName.value || 'Tú']) localScores[inputName.value || 'Tú'] = 0;
        startRoundUI();
    }

    function startGame() {
        // Leer la config de la sala y bloquear Reto Diario si ya se jugó
        roomRef.child('config').once('value', cfgSnap => {
            currentRoomMode = (cfgSnap.val() || {}).mode || 'machine';

            if (currentRoomMode === 'daily' && isDailyPlayed()) {
                showDailyAlreadyPlayed();
                window.resetQuienSoy();
                return;
            }

            waitingRoom.classList.add('hidden');
            qsChoosingPhase.classList.add('hidden');
            gameBoard.classList.remove('hidden');
            btnNextRoundQs.classList.add('hidden');

            // Live leaderboard updates
            roomRef.child('players').on('value', snap => {
                const players = snap.val() || {};
                renderLeaderboard(players);
            });

            roomRef.child('state').on('value', snapshot => {
                const state = snapshot.val();
                if (state && state.targetId) {
                    targetPlayer = playersDB.find(p => p.id === state.targetId);
                    if (targetPlayer) {
                        roomRef.child('round').once('value', rSnap => {
                            const r = rSnap.val() || 1;
                            document.getElementById('qsRoundNum').textContent = r;
                            document.getElementById('qsRoundEndMsg').classList.add('hidden');
                            btnNextRoundQs.classList.add('hidden');
                            startRoundUI();
                        });
                    }
                }
            });
        });
    }


    function startRoundUI() {
        myAttempts = 5;
        myPowerups = 3;
        attemptsDisplay.textContent = myAttempts;
        powerupsLeft.textContent = myPowerups;
        
        // Hide multiplayer powerups in local mode
        if (currentQsMode === 'local') {
            document.querySelector('[data-power="fog"]').style.display = 'none';
            document.querySelector('[data-power="minus"]').style.display = 'none';
        } else {
            document.querySelector('[data-power="fog"]').style.display = 'inline-block';
            document.querySelector('[data-power="minus"]').style.display = 'inline-block';
        }

        // Generate hangman string
        hangmanName.style.color = 'var(--text-primary)';
        
        let maskedArray = [];
        let unrevealedIndices = [];
        const fullName = targetPlayer.nombre_completo;
        for (let i = 0; i < fullName.length; i++) {
            const char = fullName[i];
            if (/[a-zA-ZáéíóúÁÉÍÓÚñÑ]/.test(char)) {
                maskedArray.push('_');
                unrevealedIndices.push(i);
            } else {
                maskedArray.push(char);
            }
        }
        
        function updateHangmanDisplay() {
            let displayStr = "";
            for (let i = 0; i < maskedArray.length; i++) {
                if (maskedArray[i] === '_') {
                    displayStr += '_ ';
                } else if (maskedArray[i] === ' ') {
                    displayStr += '   ';
                } else {
                    displayStr += maskedArray[i] + ' ';
                }
            }
            hangmanName.textContent = displayStr.trim();
        }
        updateHangmanDisplay();

        window.availableHints = [
            `Nacionalidad: ${targetPlayer.seleccion}`,
            `Posición: ${targetPlayer.posicion}`,
            `Mundiales Ganados: ${targetPlayer.mundiales_ganados}`,
            `Debut en Mundial: ${targetPlayer.debut_mundial}`,
            `Famoso: ${targetPlayer.famoso ? 'Sí' : 'No'}`,
            `Letras: ${targetPlayer.nombre_completo.replace(/\s/g, '').length}`
        ];

        document.querySelector('.qs-hints').innerHTML = '<p>Pista 1: <span id="qsHint1">' + window.availableHints.shift() + '</span></p>';

        // Timer
        roundTimeLeft = 60;
        let timeLeft = 60;
        clearInterval(timerInterval);
        timerDisplay.textContent = timeLeft + 's';
        
        timerInterval = setInterval(() => {
            timeLeft--;
            roundTimeLeft = timeLeft;
            timerDisplay.textContent = timeLeft + 's';
            
            if (timeLeft % 10 === 0 && timeLeft > 0 && timeLeft < 60) {
                if (unrevealedIndices.length > 0) {
                    const randIdx = Math.floor(Math.random() * unrevealedIndices.length);
                    const charIdx = unrevealedIndices[randIdx];
                    maskedArray[charIdx] = fullName[charIdx];
                    unrevealedIndices.splice(randIdx, 1);
                    updateHangmanDisplay();
                }
            }

            if (timeLeft % 12 === 0 && timeLeft > 0 && window.availableHints.length > 0) {
                const p = document.createElement('p');
                p.innerHTML = 'Pista: <span>' + window.availableHints.shift() + '</span>';
                p.style.animation = 'fadeIn 0.5s';
                document.querySelector('.qs-hints').appendChild(p);
            }

            if (timeLeft <= 0) {
                clearInterval(timerInterval);
                endRound(false);
            }
        }, 1000);
    }

    // Input y Autocomplete del juego online
    guessInput.addEventListener('input', () => {
        if (myAttempts <= 0) return;
        const val = guessInput.value.toLowerCase().trim();
        autocompleteBox.innerHTML = '';
        if (val.length < 2) return;

        const matches = playersDB.filter(p => p.nombre_completo.toLowerCase().includes(val)).slice(0, 4);
        matches.forEach(p => {
            const div = document.createElement('div');
            div.className = 'autocomplete-item';
            div.innerHTML = `${p.bandera} ${p.nombre_completo}`;
            div.addEventListener('click', () => {
                makeOnlineGuess(p);
                autocompleteBox.innerHTML = '';
                guessInput.value = '';
            });
            autocompleteBox.appendChild(div);
        });
    });

    function makeOnlineGuess(guessedPlayer) {
        myAttempts--;
        attemptsDisplay.textContent = myAttempts;
        
        if (guessedPlayer.id === targetPlayer.id) {
            endRound(true);
        } else if (myAttempts <= 0) {
            endRound(false);
        } else {
            // Efecto visual de fallo
            guessInput.style.borderColor = 'var(--red)';
            setTimeout(() => guessInput.style.borderColor = 'var(--bg-border)', 500);
        }
    }

    function calcPoints(timeRemaining, attemptsLeft) {
        // Max 500 pts: 300 base + up to 150 for speed + up to 50 for attempts saved
        const speedBonus = Math.round((timeRemaining / 60) * 150);
        const attemptBonus = attemptsLeft * 10;
        return 300 + speedBonus + attemptBonus;
    }

    function renderLeaderboard(players) {
        leaderboard.innerHTML = '';
        const sorted = Object.entries(players).sort((a, b) => (b[1].score || 0) - (a[1].score || 0));
        sorted.forEach(([id, p], idx) => {
            const medals = ['🥇', '🥈', '🥉'];
            const li = document.createElement('li');
            const isMe = id === myId || (isMock && p.name === (inputName.value || 'Tú'));
            li.style.cssText = `display:flex; justify-content:space-between; align-items:center;
                padding:0.5rem 0.75rem; margin-bottom:0.4rem;
                background:${isMe ? 'rgba(255,215,0,0.1)' : 'rgba(255,255,255,0.04)'};
                border-radius:8px; border-left:3px solid ${isMe ? 'var(--gold)' : 'transparent'};`;
            li.innerHTML = `<span>${medals[idx] || (idx+1)+'.'} ${p.name}${isMe ? ' <em style="font-size:0.75rem;color:var(--text-muted);">(tú)</em>' : ''}</span>
                            <span style="color:var(--gold); font-weight:800; font-size:1.1rem;">${p.score || 0} pts</span>`;
            leaderboard.appendChild(li);
        });
    }

    function endRound(win) {
        clearInterval(timerInterval);
        hangmanName.textContent = targetPlayer.nombre_completo;
        hangmanName.style.color = win ? 'var(--green)' : 'var(--red)';

        const pts = win ? calcPoints(roundTimeLeft, myAttempts) : 0;
        const roundEndMsg = document.getElementById('qsRoundEndMsg');
        const roundResult = document.getElementById('qsRoundResult');
        const roundPoints = document.getElementById('qsRoundPoints');
        roundEndMsg.classList.remove('hidden');
        if (win) {
            roundResult.textContent = '¡Acertaste! ⚡';
            roundResult.style.color = 'var(--green)';
        } else {
            roundResult.textContent = 'Era: ' + targetPlayer.nombre_completo;
            roundResult.style.color = 'var(--red)';
        }
        roundPoints.textContent = '+' + pts;
        
        if (isMock) {
            const myName = inputName.value || 'Tú';
            localScores[myName] = (localScores[myName] || 0) + pts;
            // Render local leaderboard
            const localPlayers = {};
            for (const [name, score] of Object.entries(localScores)) {
                localPlayers[name] = { name, score };
            }
            renderLeaderboard(localPlayers);
        } else if (win) {
            roomRef.child(`players/${myId}/score`).transaction(current => (current || 0) + pts);
        }

        // Check if this was round 6 (final)
        const currentRoundNum = parseInt(document.getElementById('qsRoundNum').textContent) || 1;
        const isFinalRound = currentRoundNum >= MAX_ROUNDS;
        const isDaily = currentRoomMode === 'daily';

        // Reto Diario: marcar como jugado y solo mostrar "Volver"
        if (isDaily) {
            markDailyPlayed(win);
            setTimeout(() => {
                btnNextRoundQs.textContent = '← Volver al Inicio';
                btnNextRoundQs.style.background = 'linear-gradient(135deg, #6b7280, #4b5563)';
                btnNextRoundQs.classList.remove('hidden');
                // Reemplazamos el listener con uno de un solo uso que vuelve al lobby
                btnNextRoundQs.onclick = () => {
                    btnNextRoundQs.onclick = null;
                    window.resetQuienSoy();
                };
            }, 800);
            return;
        }

        setTimeout(() => {
            if (isFinalRound) {
                btnNextRoundQs.textContent = '🏆 Ver Resultados Finales';
                btnNextRoundQs.style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
            } else {
                btnNextRoundQs.textContent = `Siguiente Ronda (${currentRoundNum + 1}/${MAX_ROUNDS})`;
                btnNextRoundQs.style.background = '';
            }
            if (isHost || isMock) {
                btnNextRoundQs.classList.remove('hidden');
            }
        }, 800);
    }

    btnNextRoundQs.addEventListener('click', () => {
        const currentRoundNum = parseInt(document.getElementById('qsRoundNum').textContent) || 1;
        const isFinalRound = currentRoundNum >= MAX_ROUNDS;

        if (isFinalRound) {
            showFinalResults();
            return;
        }

        btnNextRoundQs.classList.add('hidden');
        document.getElementById('qsRoundEndMsg').classList.add('hidden');

        if (isMock) {
            const nextRound = currentRoundNum + 1;
            document.getElementById('qsRoundNum').textContent = nextRound;
            // En mock siempre usa máquina
            const state = selectNewTarget(diffSelect.value, 'machine', qsDecade.value);
            targetPlayer = playersDB.find(p => p.id === state.targetId);
            startRoundUI();
        } else {
            roomRef.child('round').once('value', snapR => {
                const currentRound = snapR.val() || 1;
                const nextRound = currentRound + 1;
                roomRef.child('config').once('value', snapConf => {
                    const config = snapConf.val();
                    // Siempre pasamos playerChoices para el modo híbrido
                    roomRef.child('playerChoices').once('value', snapChoices => {
                        const state = selectNewTarget(
                            config.diff,
                            'players',          // siempre 'players' para activar lógica híbrida
                            config.decade,
                            snapChoices.val(),  // elecciones de jugadores
                            nextRound           // la ronda decide si usa elección o máquina
                        );
                        roomRef.update({
                            'round': nextRound,
                            'state': state
                        });
                    });
                });
            });
        }
    });

    function showFinalResults() {
        clearInterval(timerInterval);
        gameBoard.classList.add('hidden');
        
        // Reuse waiting room style for final screen
        const finalDiv = document.getElementById('qsWaitingRoom');
        finalDiv.classList.remove('hidden');
        finalDiv.querySelector('.config-card').innerHTML = `
            <h2 style="color:var(--gold); margin-bottom:1rem;">🏆 ¡Fin de la Partida!</h2>
            <p style="color:var(--text-muted); margin-bottom:1.5rem;">Clasificación Final</p>
            <ul id="qsFinalLeaderboard" style="list-style:none; padding:0; text-align:left;"></ul>
            <button class="btn-primary mt-4" style="width:100%;" onclick="window.resetQuienSoy()">↺ Jugar de Nuevo</button>
        `;
        
        const finalLB = document.getElementById('qsFinalLeaderboard');
        if (isMock) {
            const sorted = Object.entries(localScores).sort((a, b) => b[1] - a[1]);
            const medals = ['🥇', '🥈', '🥉'];
            sorted.forEach(([name, score], idx) => {
                const li = document.createElement('li');
                li.style.cssText = `display:flex; justify-content:space-between; padding:0.75rem 1rem;
                    margin-bottom:0.5rem; border-radius:10px;
                    background:${idx === 0 ? 'rgba(255,215,0,0.15)' : 'rgba(255,255,255,0.04)'};
                    border:1px solid ${idx === 0 ? 'var(--gold)' : 'rgba(255,255,255,0.1)'};`;
                li.innerHTML = `<span style="font-weight:600;">${medals[idx] || (idx+1)+'.'} ${name}</span>
                                <span style="color:var(--gold); font-weight:800; font-size:1.2rem;">${score} pts</span>`;
                finalLB.appendChild(li);
            });
        } else {
            roomRef.child('players').once('value', snap => {
                const players = snap.val() || {};
                const sorted = Object.entries(players).sort((a, b) => (b[1].score || 0) - (a[1].score || 0));
                const medals = ['🥇', '🥈', '🥉'];
                sorted.forEach(([id, p], idx) => {
                    const li = document.createElement('li');
                    const isMe = id === myId;
                    li.style.cssText = `display:flex; justify-content:space-between; padding:0.75rem 1rem;
                        margin-bottom:0.5rem; border-radius:10px;
                        background:${idx === 0 ? 'rgba(255,215,0,0.15)' : 'rgba(255,255,255,0.04)'};
                        border:1px solid ${idx === 0 ? 'var(--gold)' : 'rgba(255,255,255,0.1)'};`;
                    li.innerHTML = `<span style="font-weight:600;">${medals[idx] || (idx+1)+'.'} ${p.name}${isMe ? ' (tú)' : ''}</span>
                                    <span style="color:var(--gold); font-weight:800; font-size:1.2rem;">${p.score || 0} pts</span>`;
                    finalLB.appendChild(li);
                });
            });
        }
    }

    // Powerups
    btnsPowerup.forEach(btn => {
        btn.addEventListener('click', () => {
            if (myPowerups <= 0) return;
            myPowerups--;
            powerupsLeft.textContent = myPowerups;
            
            const power = btn.getAttribute('data-power');
            if (power === 'hint') {
                if (window.availableHints && window.availableHints.length > 0) {
                    const p = document.createElement('p');
                    p.innerHTML = '<span style="color:var(--gold)">Pista Extra: ' + window.availableHints.shift() + '</span>';
                    p.style.animation = 'fadeIn 0.5s';
                    document.querySelector('.qs-hints').appendChild(p);
                } else {
                    alert("No hay más pistas disponibles.");
                    myPowerups++;
                    powerupsLeft.textContent = myPowerups;
                }
            } else if (power === 'fog') {
                if (isMock) {
                    alert("No hay rivales en modo local");
                } else {
                    roomRef.child('events').push({ type: 'fog', sourceId: myId });
                }
            } else if (power === 'minus') {
                if (isMock) {
                    alert("No hay rivales en modo local");
                } else {
                    roomRef.child('events').push({ type: 'minus', sourceId: myId });
                }
            }
        });
    });
});
