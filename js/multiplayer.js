/* Lógica para ¿Quién Soy? Multijugador Online (Firebase) */

document.addEventListener('DOMContentLoaded', () => {
    // Si Firebase no está configurado correctamente, simulamos de forma local para demostración.
    let isMock = false;
    if (typeof window.db === 'undefined') {
        isMock = true;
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

    // State
    let roomRef = null;
    let roomCode = null;
    let myId = null;
    let isHost = false;
    
    let targetPlayer = null;
    let myAttempts = 5;
    let myPowerups = 3;
    let timerInterval = null;
    let currentQsMode = 'online'; // local, online

    window.resetQuienSoy = function() {
        clearInterval(timerInterval);
        gameBoard.classList.add('hidden');
        waitingRoom.classList.add('hidden');
        lobby.classList.remove('hidden');
        currentQsMode = 'online';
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
            if (snapshot.val() === 'playing') {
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
        // Update config and start
        roomRef.update({
            'config/diff': diffSelect.value,
            'config/mode': modeSelect.value,
            'status': 'playing',
            'round': 1,
            'state': selectNewTarget(diffSelect.value, modeSelect.value) // Firebase sync logic
        });
    });

    function selectNewTarget(diff, mode) {
        let pool = playersDB;
        if (diff === 'normal') {
            pool = pool.filter(p => p.mundiales_ganados > 0 || p.famoso);
        }

        let p;
        if (mode === 'daily') {
            const todayStr = new Date().toISOString().split('T')[0];
            const seedStr = todayStr + diff + "quiensoy";
            let hash = 0;
            for (let i = 0; i < seedStr.length; i++) {
                hash = seedStr.charCodeAt(i) + ((hash << 5) - hash);
                hash = hash & hash;
            }
            const index = Math.abs(hash) % pool.length;
            p = pool[index];
        } else {
            p = pool[Math.floor(Math.random() * pool.length)];
        }
        
        return {
            targetId: p.id,
            startTime: Date.now(),
            endTime: Date.now() + 60000 // 60s
        };
    }

    function startGameMock() {
        waitingRoom.classList.add('hidden');
        gameBoard.classList.remove('hidden');
        
        const state = selectNewTarget(diffSelect.value, modeSelect.value);
        targetPlayer = playersDB.find(p => p.id === state.targetId);
        startRoundUI();
    }

    function startGame() {
        waitingRoom.classList.add('hidden');
        gameBoard.classList.remove('hidden');

        roomRef.child('state').on('value', snapshot => {
            const state = snapshot.val();
            if (state && state.targetId) {
                targetPlayer = playersDB.find(p => p.id === state.targetId);
                startRoundUI();
            }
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
        const nameParts = targetPlayer.nombre_completo.split(' ');
        let masked = nameParts.map(part => part.replace(/[a-zA-ZáéíóúÁÉÍÓÚñÑ]/g, '_ ')).join('   ');
        hangmanName.textContent = masked;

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
        let timeLeft = 60;
        clearInterval(timerInterval);
        timerDisplay.textContent = timeLeft + 's';
        
        timerInterval = setInterval(() => {
            timeLeft--;
            timerDisplay.textContent = timeLeft + 's';
            
            if (timeLeft % 10 === 0 && timeLeft > 0 && window.availableHints.length > 0) {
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

    function endRound(win) {
        clearInterval(timerInterval);
        hangmanName.textContent = targetPlayer.nombre_completo;
        hangmanName.style.color = win ? 'var(--green)' : 'var(--red)';
        
        if (win && !isMock) {
            // Calcular puntos (100 base + segundos restantes)
            const score = 100 + parseInt(timerDisplay.textContent);
            roomRef.child(`players/${myId}/score`).transaction(current => (current || 0) + score);
        }

        setTimeout(() => {
            alert(win ? '¡Acertaste!' : 'Te quedaste sin intentos o tiempo. Era ' + targetPlayer.nombre_completo);
            // En un sistema real, aquí se sincroniza la siguiente ronda con Firebase
        }, 1000);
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
