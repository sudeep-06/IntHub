/* IntHub Enhanced - Login & Auth System */
/* Builds on the original index.html structure */

// Check auth state from localStorage or API
function checkAuth() {
    const token = localStorage.getItem('inthub_token');
    const user = localStorage.getItem('inthub_user');

    if (token && user) {
        showDashboard();
        return JSON.parse(user);
    }
    return null;
}

// Show login/signup screen
function showLoginScreen() {
    const app = document.getElementById('app');
    if (!app) return;

    app.innerHTML = `
        <div class="auth-screen">
            <div class="auth-card">
                <div class="auth-tabs">
                    <button class="auth-tab active" data-tab="login">Login</button>
                    <button class="auth-tab" data-tab="register">Register</button>
                </div>

                <div class="auth-box" id="auth-box">
                    <!-- Login form -->
                    <form id="login-form" class="auth-form">
                        <h2>Welcome Back</h2>
                        <div class="form-group">
                            <input type="text" id="login-username" placeholder="Username" required>
                        </div>
                        <div class="form-group">
                            <input type="password" id="login-password" placeholder="Password" required>
                        </div>
                        <button type="submit" class="btn btn-primary btn-block">Login</button>
                        <p class="auth-link"><a href="#" id="show-register">Create account</a></p>
                    </form>

                    <!-- Register form -->
                    <form id="register-form" class="auth-form hidden">
                        <h2>Create Account</h2>
                        <div class="form-group">
                            <input type="text" id="reg-username" placeholder="Username" required>
                        </div>
                        <div class="form-group">
                            <input type="email" id="reg-email" placeholder="Email" required>
                        </div>
                        <div class="form-group">
                            <input type="password" id="reg-password" placeholder="Password" required>
                        </div>
                        <button type="submit" class="btn btn-primary btn-block">Register</button>
                        <p class="auth-link"><a href="#" id="show-login">Already have account?</a></p>
                    </form>
                </div>
            </div>
        </div>
    `;

    // Add motion-enhanced styles
    const style = document.createElement('style');
    style.textContent = `
        .auth-screen {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            overflow: hidden;
        }

        .auth-screen::before {
            content: '';
            position: fixed;
            inset: 0;
            background:
                radial-gradient(ellipse 80% 50% at 20% 20%, rgba(79, 70, 229, 0.15) 0%, transparent 50%),
                radial-gradient(ellipse 60% 40% at 80% 80%, rgba(236, 72, 155, 0.15) 0%, transparent 50%);
            pointer-events: none;
            z-index: 0;
        }

        .auth-card {
            background: var(--card);
            border: 1px solid var(--bd);
            border-radius: 20px;
            padding: 40px 32px;
            width: 100%;
            max-width: 420px;
            position: relative;
            z-index: 10;
            animation: fadeInUp 0.5s ease-out;
        }

        @media (prefers-color-scheme: dark) {
            .auth-card { background: var(--bg); border-color: var(--bd); }
        }

        .auth-tabs {
            display: flex;
            gap: 8px;
            margin-bottom: 20px;
            padding-bottom: 12px;
            border-bottom: 1px solid var(--bd);
        }

        .auth-tabs button {
            flex: 1;
            background: none;
            border: none;
            color: var(--mut);
            padding: 8px 0;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            position: relative;
        }

        .auth-tabs button.on::after {
            content: '';
            position: absolute;
            bottom: -1px;
            left: 0;
            width: 100%;
            height: 2px;
            background: var(--pri);
        }

        .auth-tab.active {
            color: var(--pri);
        }

        .auth-tab.active::after {
            bottom: -1px;
            background: var(--pri);
        }

        .auth-box {
            padding: 20px 0;
        }

        .auth-form {
            display: none;
        }

        .auth-form.active {
            display: block;
        }

        .auth-form.hidden {
            display: none !important;
        }

        .form-group {
            margin-bottom: 16px;
        }

        .form-group label {
            display: block;
            margin-bottom: 8px;
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: var(--mut);
        }

        .form-group input {
            width: 100%;
            padding: 10px 14px;
            background: var(--bg);
            border: 1px solid var(--bd);
            border-radius: 10px;
            font: inherit;
            color: var(--tx);
            transition: border-color 0.2s, box-shadow 0.2s;
        }

        .form-group input:focus {
            outline: none;
            border-color: var(--pri);
            box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1);
        }

        .form-group input::placeholder {
            color: var(--mut);
        }

        .btn-primary {
            width: 100%;
            padding: 12px 20px;
            background: var(--pri);
            color: #fff;
            border: none;
            border-radius: 10px;
            font: inherit;
            font-weight: 600;
            cursor: pointer;
            transition: transform 0.1s, box-shadow 0.2s;
            margin-top: 8px;
        }

        .btn-primary:hover {
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
        }

        .btn-primary:active {
            transform: translateY(0);
        }

        .auth-link {
            text-align: center;
            margin-top 12px;
            font-size: 13px;
            color: var(--mut);
        }

        .auth-link a {
            color: var(--pri);
            text-decoration: none;
            font-weight: 500;
            transition: color 0.2s;
        }

        .auth-link a:hover {
            color: var(--accent);
        }

        .error-message {
            background: #fecaca;
            color: #dc2626;
            padding: 10px 14px;
            border-radius: 10px;
            margin-bottom: 16px;
            display: none;
            font-size: 12px;
        }

        .error-message.show {
            display: block;
            animation: shake 0.4s ease;
        }

        @keyframes shake {
            0%, 100% { transform: translateX(0); }
            20% { transform: translateX(-5px); }
            40% { transform: translateX(5px); }
            60% { transform: translateX(-5px); }
            80% { transform: translateX(5px); }
        }
    `;
    document.head.appendChild(style);

    // Tab switching
    document.querySelectorAll('.auth-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.auth-form').forEach(f => f.classList.add('hidden'));

            tab.classList.add('active');
            const target = tab.dataset.tab;
            document.getElementById(`auth-box-${target}`).classList.remove('hidden');
            document.getElementById(`auth-box-${target}`).classList.add('active');
        });
    });

    // Form submissions
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('register-form').addEventListener('submit', handleRegister);
}

async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value.trim();
    const error = document.getElementById('login-error');

    if (!username || !password) {
        showError(error, 'Please fill in all fields');
        return;
    }

    // Show loading state
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.textContent;
    btn.textContent = 'Logging in...';
    btn.disabled = true;

    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (response.ok) {
            localStorage.setItem('inthub_token', data.token);
            localStorage.setItem('inthub_user', JSON.stringify(data.user));
            showDashboard();
        } else {
            showError(error, data.error || 'Login failed');
        }
    } catch (err) {
        showError(error, 'Connection error. Check your internet.');
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('reg-username').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value.trim();
    const error = document.getElementById('register-error');

    if (!username || !email || !password) {
        showError(error, 'Please fill in all fields');
        return;
    }

    if (password.length < 4) {
        showError(error, 'Password must be at least 4 characters');
        return;
    }

    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.textContent;
    btn.textContent = 'Registering...';
    btn.disabled = true;

    try {
        const response = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password })
        });

        const data = await response.json();

        if (response.ok) {
            localStorage.setItem('inthub_token', data.token);
            localStorage.setItem('inthub_user', JSON.stringify(data.user));
            showDashboard();
        } else {
            showError(error, data.error || 'Registration failed');
        }
    } catch (err) {
        showError(error, 'Connection error. Check your internet.');
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
}

function showError(element, message) {
    element.textContent = message;
    element.classList.add('show');
    setTimeout(() => element.classList.remove('show'), 5000);
}

function showDashboard() {
    const user = JSON.parse(localStorage.getItem('inthub_user'));
    const app = document.getElementById('app');
    if (!app) return;

    if (!user) {
        showLoginScreen();
        return;
    }

    app.innerHTML = `
        <header class="app-header">
            <div class="header-left">
                <h1>IntHub</h1>
                <span class="mut">· internship & job finder</span>
            </div>
            <div class="header-right">
                <span class="mut" style="font-size: 13px; color: var(--mut);">
                    Welcome, ${user.name || user.username}!
                </span>
                <button class="btn btn-primary pulse-btn" onclick="handleLogout()">Logout</button>
            </div>
        </header>

        <main class="app-main">
            <div class="tabs">
                <button class="tab-active" data-tab="jobs">Jobs</button>
                <button class="tab-btn" data-tab="saved">Saved</button>
                <button class="tab-btn" data-tab="apps">Applications</button>
                <button class="tab-btn" data-tab="profile">Profile</button>
            </div>

            <section class="section" id="jobs-section">
                <!-- Jobs content loaded via API -->
            </section>

            <section class="section saved-section" id="saved-section" style="display: none;">
                <!-- Saved jobs -->
            </section>

            <section class="section apps-section" id="apps-section" style="display: none;">
                <!-- Applications -->
            </section>

            <section class="section profile-section" id="profile-section" style="display: none;">
                <!-- Profile -->
            </section>
        </main>
    `;

    // Add motion styles
    addAppStyles();

    // Tab switching
    initTabs();

    // Load jobs
    loadJobs();
}

function addAppStyles() {
    const style = document.createElement('style');
    style.textContent = `
        .app-header {
            background: var(--card);
            border-bottom: 1px solid var(--bd);
            padding: 14px 18px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            position: sticky;
            top: 0;
            z-index: 100;
            backdrop-filter: blur(8px);
        }

        @media (prefers-color-scheme: dark) {
            .app-header { background: var(--bg); border-color: var(--bd); }
        }

        .header-left h1 {
            font-size: 20px;
            font-weight: 700;
            margin: 0;
        }

        .header-right {
            display: flex;
            gap: 12px;
            align-items: center;
        }

        .tabs {
            display: flex;
            gap: 6px;
            padding: 10px 14px;
            background: var(--card);
            border-bottom: 1px solid var(--bd);
            overflow-x: auto;
            margin: 0 -14px 16px;
        }

        @media (prefers-color-scheme: dark) {
            .tabs { background: var(--bg); border-color: var(--bd); }
        }

        .tab-btn {
            border: none;
            background: none;
            color: var(--mut);
            padding: 8px 14px;
            border-radius: 99px;
            font: inherit;
            cursor: pointer;
            transition: all 0.2s ease;
            white-space: nowrap;
        }

        .tab-active {
            background: var(--pri);
            color: #fff;
        }

        .tab-btn:hover:not(.tab-active) {
            color: var(--pri);
            background: rgba(79, 70, 229, 0.1);
        }

        .section {
            max-width: 860px;
            margin: 0 auto;
            padding: 0 16px;
        }

        .job-card {
            background: var(--card);
            border: 1px solid var(--bd);
            border-radius: 16px;
            padding: 18px;
            margin-bottom: 14px;
            transition: transform 0.2s ease, box-shadow 0.2s ease;
        }

        .job-card:hover {
            transform: translateY(-4px);
            box-shadow: 0 8px 24px rgba(0,0,0,0.15);
        }

        @media (prefers-color-scheme: dark) {
            .job-card { background: var(--bg); border-color: var(--bd); }
        }

        .job-header {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            margin-bottom: 12px;
        }

        .job-title {
            font-size: 20px;
            font-weight: 800;
            margin: 0;
            line-height: 1.25;
        }

        .job-meta {
            display: flex;
            gap: 12px;
            font-size: 14px;
            color: var(--mut);
        }

        .job-tag {
            display: inline-block;
            background: var(--bg);
            border: 1px solid var(--bd);
            border-radius: 99px;
            padding: 1px 8px;
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            margin: 2px 4px 2px 0;
        }

        .tag-new { background: #fee2e2; border-color: #fca5a5; color: #fc8181; }
        .tag-remote { background: #effective; border-color: #a855f7; color: #8b5cf6; }
        .tag-source { background: #f3f4f6; border-color: #d1d5db; color: #6b7280; }

        .job-action-buttons {
            display: flex;
            gap: 8px;
            margin-top: 12px;
        }

        .job-btn {
            flex: 1;
            padding: 8px 12px;
            background: none;
            border: 1px solid var(--bd);
            border-radius: 8px;
            font: inherit;
            color: var(--mut);
            cursor: pointer;
            transition: all 0.2s ease;
        }

        .job-btn.save-btn {
            background: rgba(79, 70, 229, 0.1);
            color: var(--pri);
            border-color: var(--pri);
        }

        .job-btn.save-btn:hover {
            background: var(--pri);
            color: #fff;
        }

        .job-btn.track-btn {
            background: rgba(79, 70, 229, 0.1);
            color: var(--pri);
            border-color: var(--pri);
        }

        .job-btn.track-btn:hover {
            background: var(--pri);
            color: #fff;
        }

        .job-btn.delete-btn {
            background: #fee2e2;
            color: #fc8181;
            border-color: #fca5a5;
        }

        .job-btn.delete-btn:hover {
            background: #fc8181;
            color: #fff;
        }

        .job-type {
            font-size: 13px;
            color: var(--mut);
            margin-top: 8px;
        }

        .job-description {
            color: var(--mut);
            font-size: 13px;
            line-height: 1.5;
            margin: 12px 0;
            display: -webkit-box;
            -webkit-line-clamp: 3;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }

        .job-link {
            color: var(--pri);
            text-decoration: none;
            font-weight: 600;
            margin-top: 8px;
            display: inline-block;
        }

        .no-jobs {
            text-align: center;
            padding: 40px 20px;
            color: var(--mut);
        }

        .profile-card {
            background: var(--card);
            border: 1px solid var(--bd);
            border-radius: 16px;
            padding: 24px;
        }

        @media (prefers-color-scheme: dark) {
            .profile-card { background: var(--bg); border-color: var(--bd); }
        }

        .profile-input {
            width: 100%;
            padding: 10px 14px;
            background: var(--bg);
            border: 1px solid var(--bd);
            border-radius: 10px;
            font: inherit;
            color: var(--tx);
            margin-bottom: 12px;
            transition: border-color 0.2s;
        }

        .profile-input:focus {
            outline: none;
            border-color: var(--pri);
        }

        .profile-textarea {
            width: 100%;
            min-height: 80px;
            padding: 10px 14px;
            background: var(--bg);
            border: 1px solid var(--bd);
            border-radius: 10px;
            font: inherit;
            color: var(--tx);
            resize: vertical;
            margin-bottom: 12px;
            transition: border-color 0.2s;
        }

        .profile-textarea:focus {
            outline: none;
            border-color: var(--pri);
        }
    `;
    document.head.appendChild(style);
}

function initTabs() {
    const tabs = document.querySelectorAll('.tab-btn');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('tab-active'));
            tab.classList.add('tab-active');

            document.querySelectorAll('.section').forEach(s => s.style.display = 'none');

            const target = tab.dataset.tab;
            document.getElementById(`${target}-section`).style.display = 'block';

            if (target === 'jobs') loadJobs();
            if (target === 'profile') loadProfile();
        });
    });
}

async function loadJobs() {
    const section = document.getElementById('jobs-section');
    if (!section) return;

    // Show loading
    section.innerHTML = '<div class="mut text-center py-8">Loading jobs...</div>';

    try {
        const response = await fetch('/api/jobs/search?query=' + encodeURIComponent(document.getElementById('job-search').value || ''));
        const data = await response.json();

        if (data.error) {
            section.innerHTML = `<div class="error" style="color: #dc2626;">${data.error}</div>`;
            return;
        }

        renderJobs(section, data.jobs || []);
    } catch (err) {
        section.innerHTML = '<div class="error" style="color: #dc2626;">Could not load jobs. Check your internet connection.</div>';
    }
}

function renderJobs(section, jobs) {
    if (!jobs.length) {
        section.innerHTML = '<div class="no-jobs">Press Search to load opportunities</div>';
        return;
    }

    section.innerHTML = jobs.map((j, i) => `
        <article class="job-card" style="animation: fadeInUp 0.4s ease ${i * 0.1}s forwards;">
            <div class="job-header">
                <h3 class="job-title">${escapeHtml(j.title)}</h3>
                <span class="job-type">${fmtType(j.type)}</span>
            </div>

            <div class="job-meta">
                <span><svg width="16" height="16" viewBox="0 0 24 24" style="stroke: var(--mut); fill: none;"><path d="M21 10c0 7-9 13-9 13S3 10 3 3a9 9 0 0 1 18 0z"/></svg> ${j.company || 'Company'}</span>
                <span><svg width="16" height="16" viewBox="0 0 24 24" style="stroke: var(--mut); fill: none;"><path d="M5 3v4h14V3H5zm0 4v4h12V7H5zm0 4v4h10V11H5z"/></svg> ${j.location || 'Location'}</span>
                ${j.remote ? '<span><svg width="16" height="16" viewBox="0 0 24 24" style="stroke: var(--ok); fill: none;"><path d="M13 10V3L4 14h7v7l7-7z"/></svg> Remote</span>' : ''}
                ${j.source ? '<span><svg width="16" height="16" viewBox="0 0 24 24" style="stroke: var(--mut); fill: none;"><path d="M12 6v6l4 2v10c0 4-1.5 7-4 7C7 17 3 14 3 11V7l4-2V6z"/></svg> ${j.source}</span>' : ''}
            </div>

            <p class="job-description">${truncateText(j.text, 300)}</p>

            <div class="job-action-buttons">
                <button class="job-btn save-btn" onclick="saveJob(${j.id})">
                    ${isJobSaved(j.id) ? '★ Saved' : '☆ Save'}
                </button>
                <button class="job-btn track-btn" onclick="trackApplication(${j.id})">
                    ${isJobApplied(j.id) ? 'Tracked ✓' : 'Track application'}
                </button>
            </div>

            <a class="job-link" href="${j.url || '#'}" target="_blank" rel="noopener noreferrer">
                Apply Now →
            </a>
        </article>
    `).join('');
}

function fmtType(t) {
    return String(t || '').replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function truncateText(text, maxChars) {
    if (!text) return '';
    if (text.length <= maxChars) return text;
    return text.substring(0, maxChars).trim() + '…';
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function isJobSaved(jobId) {
    const saved = JSON.parse(localStorage.getItem('inthub_saved') || '[]');
    return saved.includes(String(jobId));
}

function saveJob(jobId) {
    let saved = JSON.parse(localStorage.getItem('inthub_saved') || '[]');

    if (isJobSaved(jobId)) {
        saved = saved.filter(id => id !== String(jobId));
    } else {
        saved.push(String(jobId));
    }

    localStorage.setItem('inthub_saved', JSON.stringify(saved));
    loadJobs(); // Refresh
}

function isJobApplied(jobId) {
    const apps = JSON.parse(localStorage.getItem('inthub_apps') || '[]');
    return apps.includes(String(jobId));
}

function trackApplication(jobId) {
    let apps = JSON.parse(localStorage.getItem('inthub_apps') || '[]');

    if (isJobApplied(jobId)) {
        apps = apps.filter(id => id !== String(jobId));
    } else {
        apps.push(String(jobId));
    }

    localStorage.setItem('inthub_apps', JSON.stringify(apps));
    loadJobs(); // Refresh
}

async function loadProfile() {
    const section = document.getElementById('profile-section');
    if (!section) return;

    const user = JSON.parse(localStorage.getItem('inthub_user') || '{}');

    section.innerHTML = `
        <div class="profile-card">
            <h3>Your Profile</h3>

            <div class="form-group">
                <label>Name</label>
                <input type="text" class="profile-input" id="profile-name"
                       value="${user.name || ''}" placeholder="Your name">
            </div>

            <div class="form-group">
                <label>Skills (comma separated)</label>
                <textarea class="profile-textarea" id="profile-skills"
                          placeholder="Skills, comma separated: python, sql, react">${user.skills || ''}</textarea>
            </div>

            <div class="form-group">
                <label>Resume URL</label>
                <input type="url" class="profile-input" id="profile-resume"
                       value="${user.resume || ''}" placeholder="https://link-to-your-resume">
            </div>

            <button class="btn btn-primary" onclick="saveProfile()">
                Save Profile
            </button>
        </div>
    `;
}

function saveProfile() {
    const name = document.getElementById('profile-name').value.trim();
    const skills = document.getElementById('profile-skills').value.trim();
    const resume = document.getElementById('profile-resume').value.trim();
    const user = JSON.parse(localStorage.getItem('inthub_user') || '{}');

    if (!name) {
        showError($('#profile-error'), 'Name is required');
        return;
    }

    user.name = name;
    user.skills = skills.split(',').map(s => s.trim()).filter(Boolean).slice(0, 50);
    user.resume = resume || '';

    localStorage.setItem('inthub_user', JSON.stringify(user));
    loadProfile();

    // Refresh jobs with new skills
    loadJobs();
}

function handleLogout() {
    localStorage.removeItem('inthub_token');
    localStorage.removeItem('inthub_user');
    showLoginScreen();
}

// Initialize on DOMContentLoaded
document.addEventListener('DOMContentLoaded', () => {
    const user = checkAuth();
    if (user) {
        showDashboard();
    } else {
        showLoginScreen();
    }

    initMotionEffects();
});
</script>