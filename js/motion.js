/* IntHub - Enhanced with motion graphics, auth, and database support */
/* These enhancements build on the existing index.html structure */

// Motion animation state
const motionState = {
    particles: [],
    initialized: false
};

// Initialize motion particles
function initParticles() {
    if (motionState.initialized) return;

    const container = document.getElementById('particle-container');
    if (!container) return;

    const count = 20;
    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        p.style.cssText = `
            left: ${Math.random() * 100}%;
            top: ${Math.random() * 100}%;
            width: ${2 + Math.random() * 4}px;
            height: ${2 + Math.random() * 4}px;
            background: ${Math.random() > 0.5 ? '#4f46e5' : '#ec4899'};
            animation: float ${6 + Math.random() * 4}s ease-in-out infinite;
        `;
        container.appendChild(p);
        motionState.particles.push(p);
    }

    motionState.initialized = true;
}

// Float animation keyframes (added to stylesheet)
function addFloatAnimation() {
    if (document.getElementById('float-anim')) return;

    const style = document.createElement('style');
    style.id = 'float-anim';
    style.textContent = `
        @keyframes float {
            0%, 100% { transform: translateY(0) translateX(0); }
            50% { transform: translateY(-20px) translateX(10px); }
        }

        @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.6; }
        }

        @keyframes fadeInUp {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
        }
    `;
    document.head.appendChild(style);
}

// Pulse effect for buttons
function addPulseEffect() {
    const style = document.createElement('style');
    style.textContent = `
        .pulse-btn { animation: pulse 2s ease-in-out infinite; }
        .tag:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
        .job:hover { transform: translateY(-4px); box-shadow: 0 8px 24px rgba(0,0,0,0.15); }
    `;
    document.head.appendChild(style);
}

// Staggered entrance for cards
function initStaggeredEntrance() {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry, index) => {
            if (entry.isIntersecting) {
                setTimeout(() => {
                    entry.target.style.opacity = '1';
                    entry.target.style.transform = 'translateY(0)';
                }, index * 100);
            }
        });
    }, { threshold: 0.1 });

    document.querySelectorAll('.job, .card, .tag').forEach((el, i) => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(20px)';
        el.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
        observer.observe(el);
    });
}

// Add CSS vars for dark mode transition
function addDarkModeVars() {
    const html = document.documentElement;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');

    html.style.transition = 'color-scheme 0.3s ease, background-color 0.3s ease';

    prefersDark.addEventListener('change', (e) => {
        if (e.matches) {
            html.setAttribute('data-theme', 'dark');
        } else {
            html.removeAttribute('data-theme');
        }
    });
}

// Initialize all motion effects
function initMotionEffects() {
    addFloatAnimation();
    addPulseEffect();
    initStaggeredEntrance();
    addDarkModeVars();

    // Initialize particles after a short delay
    setTimeout(initParticles, 100);
}

// Export for use in HTML
window.initMotionEffects = initMotionEffects;
window.motionState = motionState;
</script>