/* Lógica para la vista "Base de Datos" */
document.addEventListener('DOMContentLoaded', () => {
    if (!window.JUGADORES) return;

    const players = window.JUGADORES;
    const tableBody = document.getElementById('tableBody');
    const searchInput = document.getElementById('searchInput');
    const filterYear = document.getElementById('filterYear');
    const filterCountry = document.getElementById('filterCountry');
    const filterRole = document.getElementById('filterRole');
    const btnReset = document.getElementById('btnReset');
    const resultsCount = document.getElementById('resultsCount');
    const searchClear = document.getElementById('searchClear');

    const ITEMS_PER_PAGE = 50;
    let currentPage = 1;
    let filteredData = [...players];

    // Popula selectores
    const years = new Set();
    const countries = new Set();
    players.forEach(p => {
        countries.add(p.seleccion);
        if (p.mundiales) {
            p.mundiales.forEach(m => years.add(m.year));
        }
    });

    [...years].sort((a,b)=>b-a).forEach(y => {
        const opt = document.createElement('option');
        opt.value = y; opt.textContent = y;
        filterYear.appendChild(opt);
    });

    [...countries].sort().forEach(c => {
        const opt = document.createElement('option');
        opt.value = c; opt.textContent = c;
        filterCountry.appendChild(opt);
    });

    function applyFilters() {
        const term = searchInput.value.toLowerCase().trim();
        const year = filterYear.value;
        const country = filterCountry.value;
        const role = filterRole.value;

        filteredData = players.filter(p => {
            let match = true;
            if (term) {
                match = p.nombre_completo.toLowerCase().includes(term) || p.seleccion.toLowerCase().includes(term);
            }
            if (match && year) {
                match = p.mundiales && p.mundiales.some(m => m.year == year);
            }
            if (match && country) {
                match = p.seleccion === country;
            }
            if (match && role) {
                match = p.posicion === role;
            }
            return match;
        });

        searchClear.classList.toggle('visible', term.length > 0);
        currentPage = 1;
        renderTable();
    }

    function renderTable() {
        tableBody.innerHTML = '';
        resultsCount.innerHTML = `Mostrando <strong>${filteredData.length}</strong> jugadores`;

        const start = (currentPage - 1) * ITEMS_PER_PAGE;
        const end = start + ITEMS_PER_PAGE;
        const pageData = filteredData.slice(start, end);

        if (pageData.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 2rem;">No se encontraron resultados</td></tr>`;
            document.getElementById('pagination').innerHTML = '';
            return;
        }

        pageData.forEach(p => {
            const tr = document.createElement('tr');
            if (p.mundiales_ganados > 0) tr.classList.add('champion-row');
            
            tr.innerHTML = `
                <td>
                    <div class="player-name-cell">
                        <span class="player-name-main">${p.nombre} <strong>${p.apellido}</strong></span>
                        <span class="player-name-sub">${p.apodo ? '"'+p.apodo+'"' : ''}</span>
                    </div>
                </td>
                <td>
                    <div class="flag-country">
                        <span class="flag-emoji">${p.bandera}</span>
                        <span class="country-name">${p.seleccion}</span>
                    </div>
                </td>
                <td><span class="pos-badge pos-${p.posicion.substring(0,3)}">${p.posicion}</span></td>
                <td><span class="year-badge">${p.debut_mundial || '-'}</span></td>
                <td>
                    <div style="display:flex; gap: 4px; align-items:center;">
                        <span>${p.mundiales ? p.mundiales.length : 0}</span>
                        ${p.mundiales_ganados > 0 ? `<span class="champ-icon" title="${p.mundiales_ganados} ganados">🏆x${p.mundiales_ganados}</span>` : ''}
                    </div>
                </td>
                <td><button class="btn-detail" data-id="${p.id}">Ver Perfil</button></td>
            `;
            tr.addEventListener('click', (e) => {
                if(!e.target.classList.contains('btn-detail')) {
                    showPlayerModal(p);
                }
            });
            const btn = tr.querySelector('.btn-detail');
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                showPlayerModal(p);
            });
            tableBody.appendChild(tr);
        });

        renderPagination();
    }

    function renderPagination() {
        const totalPages = Math.ceil(filteredData.length / ITEMS_PER_PAGE);
        const pagContainer = document.getElementById('pagination');
        pagContainer.innerHTML = '';

        if (totalPages <= 1) return;

        const maxButtons = 5;
        let startPage = Math.max(1, currentPage - Math.floor(maxButtons / 2));
        let endPage = startPage + maxButtons - 1;

        if (endPage > totalPages) {
            endPage = totalPages;
            startPage = Math.max(1, endPage - maxButtons + 1);
        }

        if (startPage > 1) {
            pagContainer.appendChild(createPageBtn(1));
            if (startPage > 2) {
                const el = document.createElement('span');
                el.className = 'page-ellipsis';
                el.textContent = '...';
                pagContainer.appendChild(el);
            }
        }

        for (let i = startPage; i <= endPage; i++) {
            pagContainer.appendChild(createPageBtn(i));
        }

        if (endPage < totalPages) {
            if (endPage < totalPages - 1) {
                const el = document.createElement('span');
                el.className = 'page-ellipsis';
                el.textContent = '...';
                pagContainer.appendChild(el);
            }
            pagContainer.appendChild(createPageBtn(totalPages));
        }
    }

    function createPageBtn(page) {
        const btn = document.createElement('button');
        btn.className = `page-btn ${page === currentPage ? 'active' : ''}`;
        btn.textContent = page;
        btn.addEventListener('click', () => {
            currentPage = page;
            renderTable();
            document.getElementById('tableSection').scrollIntoView({ behavior: 'smooth' });
        });
        return btn;
    }

    // Modal
    const modalOverlay = document.getElementById('modalOverlay');
    const modalClose = document.getElementById('modalClose');

    function showPlayerModal(p) {
        document.getElementById('modalAvatar').textContent = p.bandera;
        document.getElementById('modalName').textContent = p.nombre_completo;
        
        let metaHtml = `
            <span class="year-badge">${p.seleccion}</span>
            <span class="pos-badge pos-${p.posicion.substring(0,3)}">${p.posicion}</span>
            <span style="color:var(--text-muted); font-size: 0.8rem;">Nacido: ${p.nacimiento}</span>
        `;
        document.getElementById('modalMeta').innerHTML = metaHtml;

        let bodyHtml = `
            <div class="modal-stat">
                <div class="modal-stat-label">Debut Mundial</div>
                <div class="modal-stat-value">${p.debut_mundial || '-'}</div>
            </div>
            <div class="modal-stat">
                <div class="modal-stat-label">Títulos Mundiales</div>
                <div class="modal-stat-value ${p.mundiales_ganados > 0 ? 'gold' : ''}">${p.mundiales_ganados}</div>
            </div>
            <div class="modal-tournaments">
                <div class="modal-stat-label">Historial de Mundiales</div>
                <div class="tournament-chips">
        `;
        
        if (p.mundiales) {
            p.mundiales.forEach(m => {
                let badgeClass = m.campeon ? 'tournament-chip won' : 'tournament-chip';
                let info = `Edad: ${m.edad} | ${m.rol}`;
                if (m.media) info += ` | Media: ${m.media}`;
                bodyHtml += `<span class="${badgeClass}" title="${info}">${m.year}${m.campeon?' 🏆':''}</span>`;
            });
        }
        
        bodyHtml += `</div></div>`;
        
        document.getElementById('modalBody').innerHTML = bodyHtml;
        modalOverlay.classList.add('open');
    }

    modalClose.addEventListener('click', () => modalOverlay.classList.remove('open'));
    modalOverlay.addEventListener('click', (e) => {
        if(e.target === modalOverlay) modalOverlay.classList.remove('open');
    });

    // Event Listeners Filtros
    searchInput.addEventListener('input', applyFilters);
    searchClear.addEventListener('click', () => {
        searchInput.value = '';
        applyFilters();
    });
    filterYear.addEventListener('change', applyFilters);
    filterCountry.addEventListener('change', applyFilters);
    filterRole.addEventListener('change', applyFilters);
    btnReset.addEventListener('click', () => {
        searchInput.value = '';
        filterYear.value = '';
        filterCountry.value = '';
        filterRole.value = '';
        applyFilters();
    });

    // Init
    applyFilters();
});
