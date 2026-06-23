document.addEventListener('DOMContentLoaded', () => {
  const navBtns = document.querySelectorAll('.nav-btn, .nav-btn-icon[data-target]');
  const viewSections = document.querySelectorAll('.view-section');

  // Inicializa la vista según el hash de la URL o por defecto 'home'
  let initialView = window.location.hash.replace('#', '') || 'home';
  if (!document.getElementById('view-' + initialView)) {
    initialView = 'home';
  }
  switchView(initialView);

  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-target');
      window.location.hash = target;
      switchView(target);
    });
  });

  function switchView(target) {
    // Actualizar botones
    navBtns.forEach(btn => {
      if (btn.getAttribute('data-target') === target) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // Actualizar secciones
    viewSections.forEach(section => {
      if (section.id === 'view-' + target) {
        section.classList.remove('hidden');
        section.classList.add('active');
        
        // Reset state for specific games
        if (target === 'wordle' && window.resetWordle) window.resetWordle();
        if (target === 'armatuxi' && window.resetDraft) window.resetDraft();
        if (target === 'quiensoy' && window.resetQuienSoy) window.resetQuienSoy();
        
      } else {
        section.classList.add('hidden');
        section.classList.remove('active');
      }
    });

    // Ocultar modal si estuviera abierto
    const modalOverlay = document.getElementById('modalOverlay');
    if(modalOverlay) modalOverlay.classList.remove('open');
  }

  // Listener para cambios de hash manuales
  window.addEventListener('hashchange', () => {
    let target = window.location.hash.replace('#', '');
    if (document.getElementById('view-' + target)) {
      switchView(target);
    }
  });
});
