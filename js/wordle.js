/* Lógica para Mundial Wordle */
document.addEventListener('DOMContentLoaded', () => {
    if (!window.JUGADORES) return;

    const players = window.JUGADORES;
    const setupSection = document.getElementById('wordleSetup');
    const boardSection = document.getElementById('wordleBoard');
    const btnStart = document.getElementById('btnStartWordle');
    const btnNew = document.getElementById('btnNewWordle');
    const btnPlayAgain = document.getElementById('btnPlayAgainWordle');
    
    const attemptsDisplay = document.getElementById('wordleAttempts');
    const guessesContainer = document.getElementById('wordleGuessesContainer');
    const guessInput = document.getElementById('wordleGuessInput');
    const autocompleteBox = document.getElementById('wordleAutocomplete');
    const gameOverModal = document.getElementById('wordleGameOver');
    
    const hintsBox = document.getElementById('wordleHintsBox');
    const hintsList = document.getElementById('wordleHintsList');

    let targetPlayer = null;
    let attempts = 0;
    const MAX_ATTEMPTS = 5;
    let gameOver = false;
    let currentMode = 'normal'; // normal o hardcore

    window.resetWordle = function() {
        boardSection.classList.add('hidden');
        setupSection.classList.remove('hidden');
        gameOverModal.classList.add('hidden');
    };

    // Opciones de filtro en setup
    const radiosDiff = document.getElementsByName('wordleDiff');
    const radiosType = document.getElementsByName('wordleType');
    const selectDecade = document.getElementById('wordleDecade');

    btnStart.addEventListener('click', initGame);
    btnNew.addEventListener('click', () => {
        // Al pulsar nuevo, forzamos modo random para no repetir el diario
        for (const r of radiosType) if(r.value === 'random') r.checked = true;
        initGame();
    });
    btnPlayAgain.addEventListener('click', () => {
        gameOverModal.classList.add('hidden');
        initGame();
    });

    function initGame() {
        // Obtener config
        for (const radio of radiosDiff) {
            if (radio.checked) currentMode = radio.value;
        }
        const decade = selectDecade.value;

        // Filtrar pool de jugadores
        let pool = players;
        
        // Filtro década
        if (decade === '2000') {
            pool = pool.filter(p => p.debut_mundial >= 2002);
        } else if (decade === '1980') {
            pool = pool.filter(p => p.debut_mundial >= 1982 && p.debut_mundial <= 1998);
        } else if (decade === 'classic') {
            pool = pool.filter(p => p.debut_mundial <= 1978);
        }

        // Filtro dificultad
        if (currentMode === 'normal') {
            // Famosos o de selecciones campeonas
            const seleccionesFamosas = ['Brasil', 'Alemania', 'Italia', 'Argentina', 'Francia', 'Uruguay', 'Inglaterra', 'España'];
            pool = pool.filter(p => p.famoso || p.mundiales_ganados > 0 || seleccionesFamosas.includes(p.seleccion));
        }

        if (pool.length === 0) {
            alert("No hay suficientes jugadores con esos filtros. Usando todos.");
            pool = players;
        }

        // Determinar si es reto diario
        let isDaily = false;
        for (const radio of radiosType) {
            if (radio.checked && radio.value === 'daily') isDaily = true;
        }

        if (isDaily) {
            // Seed basado en fecha + dificultad + decada
            const todayStr = new Date().toISOString().split('T')[0];
            const seedStr = todayStr + currentMode + decade;
            let hash = 0;
            for (let i = 0; i < seedStr.length; i++) {
                hash = seedStr.charCodeAt(i) + ((hash << 5) - hash);
                hash = hash & hash;
            }
            const index = Math.abs(hash) % pool.length;
            targetPlayer = pool[index];
        } else {
            // Aleatorio
            targetPlayer = pool[Math.floor(Math.random() * pool.length)];
        }
        
        // Reset estado
        attempts = 0;
        gameOver = false;
        attemptsDisplay.textContent = MAX_ATTEMPTS;
        guessesContainer.innerHTML = '';
        guessInput.value = '';
        guessInput.disabled = false;
        autocompleteBox.innerHTML = '';
        gameOverModal.classList.add('hidden');
        
        document.getElementById('wordleDiffBadge').textContent = currentMode.toUpperCase();
        if (currentMode === 'hardcore') {
            document.getElementById('wordleDiffBadge').style.background = 'var(--red)';
            document.getElementById('wordleDiffBadge').style.borderColor = 'darkred';
        } else {
            document.getElementById('wordleDiffBadge').style.background = 'var(--green)';
            document.getElementById('wordleDiffBadge').style.borderColor = 'darkgreen';
        }

        // Pistas Hardcore
        if (currentMode === 'hardcore') {
            hintsBox.classList.remove('hidden');
            hintsList.innerHTML = `
                <li><strong>Iniciales:</strong> ${targetPlayer.nombre.charAt(0)}. ${targetPlayer.apellido.charAt(0)}.</li>
                <li><strong>Debut en Mundial:</strong> ${targetPlayer.debut_mundial}</li>
                <li><strong>Mundiales Ganados:</strong> ${targetPlayer.mundiales_ganados}</li>
            `;
        } else {
            hintsBox.classList.add('hidden');
        }

        // Mostrar tablero
        setupSection.classList.add('hidden');
        boardSection.classList.remove('hidden');
        guessInput.focus();
    }

    // Autocomplete
    guessInput.addEventListener('input', () => {
        if (gameOver) return;
        const val = guessInput.value.toLowerCase().trim();
        autocompleteBox.innerHTML = '';
        if (val.length < 2) return;

        const matches = players.filter(p => p.nombre_completo.toLowerCase().includes(val)).slice(0, 5);
        
        matches.forEach(p => {
            const div = document.createElement('div');
            div.className = 'autocomplete-item';
            div.innerHTML = `${p.bandera} ${p.nombre_completo}`;
            div.addEventListener('click', () => {
                makeGuess(p);
                autocompleteBox.innerHTML = '';
                guessInput.value = '';
            });
            autocompleteBox.appendChild(div);
        });
    });

    // Ocultar autocomplete al hacer click fuera
    document.addEventListener('click', (e) => {
        if (e.target !== guessInput && e.target !== autocompleteBox) {
            autocompleteBox.innerHTML = '';
        }
    });

    function makeGuess(guessedPlayer) {
        if (gameOver) return;
        
        attempts++;
        attemptsDisplay.textContent = Math.max(0, MAX_ATTEMPTS - attempts);

        const isCorrect = guessedPlayer.id === targetPlayer.id;

        // Comprobaciones de atributos
        const isSameCountry = guessedPlayer.seleccion === targetPlayer.seleccion;
        const isSamePos = guessedPlayer.posicion === targetPlayer.posicion;
        
        // Debut: flecha arriba/abajo
        let debutMatch = '';
        if (guessedPlayer.debut_mundial === targetPlayer.debut_mundial) debutMatch = 'correct';
        else debutMatch = 'partial';
        let debutArrow = guessedPlayer.debut_mundial > targetPlayer.debut_mundial ? '⬇️' : (guessedPlayer.debut_mundial < targetPlayer.debut_mundial ? '⬆️' : '✅');

        // Ganados: flecha arriba/abajo
        let wonMatch = '';
        if (guessedPlayer.mundiales_ganados === targetPlayer.mundiales_ganados) wonMatch = 'correct';
        else wonMatch = 'partial';
        let wonArrow = guessedPlayer.mundiales_ganados > targetPlayer.mundiales_ganados ? '⬇️' : (guessedPlayer.mundiales_ganados < targetPlayer.mundiales_ganados ? '⬆️' : '✅');

        // Renderizar fila
        const row = document.createElement('div');
        row.className = 'wordle-guess-row';
        row.style.animation = `fade-in-up 0.5s ease both`;

        row.innerHTML = `
            <div class="guess-cell ${isCorrect ? 'correct' : 'wrong'}">${guessedPlayer.nombre_completo}</div>
            <div class="guess-cell ${isSameCountry ? 'correct' : 'wrong'}">${guessedPlayer.bandera} ${guessedPlayer.seleccion}</div>
            <div class="guess-cell ${isSamePos ? 'correct' : 'wrong'}">${guessedPlayer.posicion}</div>
            <div class="guess-cell ${debutMatch}">${guessedPlayer.debut_mundial} ${debutArrow}</div>
            <div class="guess-cell ${wonMatch}">${guessedPlayer.mundiales_ganados} ${wonArrow}</div>
        `;

        guessesContainer.prepend(row);

        if (isCorrect) {
            endGame(true);
        } else if (attempts >= MAX_ATTEMPTS) {
            endGame(false);
        }
    }

    function endGame(win) {
        gameOver = true;
        guessInput.disabled = true;
        
        const title = document.getElementById('wordleResultTitle');
        title.textContent = win ? '¡Magnífico! Has acertado' : '¡Fin del juego! No lo lograste';
        title.style.color = win ? 'var(--green)' : 'var(--red)';

        const revealed = document.getElementById('wordleRevealedPlayer');
        revealed.innerHTML = `
            <div style="font-size: 3rem; margin-bottom: 0.5rem;">${targetPlayer.bandera}</div>
            <h4>${targetPlayer.nombre_completo}</h4>
            <p class="text-muted">${targetPlayer.seleccion} | ${targetPlayer.posicion} | Debut: ${targetPlayer.debut_mundial}</p>
        `;

        gameOverModal.classList.remove('hidden');
        
        // Save stats
        let stats = JSON.parse(localStorage.getItem('mundiadle_stats') || '{"played":0,"wins":0,"streak":0}');
        stats.played++;
        if (win) {
            stats.wins++;
            stats.streak++;
        } else {
            stats.streak = 0;
        }
        localStorage.setItem('mundiadle_stats', JSON.stringify(stats));
    }

    window.showStatsModal = function() {
        let stats = JSON.parse(localStorage.getItem('mundiadle_stats') || '{"played":0,"wins":0,"streak":0}');
        document.getElementById('statPlayed').textContent = stats.played;
        document.getElementById('statWins').textContent = stats.wins;
        document.getElementById('statStreak').textContent = stats.streak;
        document.getElementById('statsModalOverlay').classList.add('open');
    };
});
