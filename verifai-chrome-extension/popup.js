// DOM refs
const $ = id => document.getElementById(id);

const dom = {
    themeBtn: $('theme-toggle'),
    themeIcon: $('theme-icon'),
    settingsBtn: $('settings-btn'),
    helpBtn: $('help-btn'),
    statusDot: document.querySelector('.status-dot'),
    statusText: $('status-text'),
    textPreview: $('selected-text-preview'),
    verifyBtn: $('verify-btn'),
    loadingSection: $('loading-section'),
    resultsSection: $('results-section'),
    resultsContent: $('results-content'),
    copyBtn: $('copy-btn'),
    clearBtn: $('clear-btn'),
    errorSection: $('error-section'),
    errorTitle: $('error-title'),
    errorMsg: $('error-message'),
    retryBtn: $('retry-btn'),
    helpModal: $('help-modal'),
    helpClose: $('help-close'),
    settingsModal: $('settings-modal'),
    settingsClose: $('settings-close'),
    apiInput: $('api-endpoint'),
    autoDetect: $('auto-detect'),
    saveBtn: $('save-settings'),
    toast: $('toast'),
    toastMsg: $('toast-message')
};

// state
let selectedText = '';
let loading = false;
let lastResult = null;
let settings = {
    api: 'http://localhost:5000',
    autoDetect: true,
    theme: 'dark'
};

// theme stuff
function initTheme() {
    settings.theme = localStorage.getItem('verifai_theme') || 'dark';
    setTheme(settings.theme);
}

function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem('verifai_theme', t);
    
    // update icon
    dom.themeIcon.innerHTML = t === 'dark' 
        ? '<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
        : '<circle cx="12" cy="12" r="5" stroke="currentColor" stroke-width="2"/><line x1="12" y1="1" x2="12" y2="3" stroke="currentColor" stroke-width="2"/><line x1="12" y1="21" x2="12" y2="23" stroke="currentColor" stroke-width="2"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" stroke="currentColor" stroke-width="2"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" stroke="currentColor" stroke-width="2"/><line x1="1" y1="12" x2="3" y2="12" stroke="currentColor" stroke-width="2"/><line x1="21" y1="12" x2="23" y2="12" stroke="currentColor" stroke-width="2"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" stroke="currentColor" stroke-width="2"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" stroke="currentColor" stroke-width="2"/>';
}

function toggleTheme() {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    setTheme(settings.theme);
}

// settings
function loadSettings() {
    try {
        const saved = localStorage.getItem('verifai_settings');
        if (saved) settings = { ...settings, ...JSON.parse(saved) };
    } catch (e) {}
    
    dom.apiInput.value = settings.api;
    dom.autoDetect.checked = settings.autoDetect;
}

function saveSettings() {
    settings.api = dom.apiInput.value.trim() || 'http://localhost:5000';
    settings.autoDetect = dom.autoDetect.checked;
    localStorage.setItem('verifai_settings', JSON.stringify(settings));
    closeModal('settings');
    toast('Settings saved');
}

// UI helpers
function setStatus(type, text) {
    dom.statusDot.classList.remove('error', 'loading');
    if (type === 'error') dom.statusDot.classList.add('error');
    if (type === 'loading') dom.statusDot.classList.add('loading');
    dom.statusText.textContent = text;
}

function showSection(name) {
    dom.loadingSection.style.display = 'none';
    dom.resultsSection.style.display = 'none';
    dom.errorSection.style.display = 'none';
    
    if (name === 'loading') dom.loadingSection.style.display = 'flex';
    if (name === 'results') dom.resultsSection.style.display = 'block';
    if (name === 'error') dom.errorSection.style.display = 'flex';
}

function updatePreview(text) {
    if (text && text.trim()) {
        selectedText = text.trim();
        const short = text.length > 200 ? text.slice(0, 200) + '...' : text;
        dom.textPreview.innerHTML = `<p>${escapeHtml(short)}</p>`;
        dom.verifyBtn.disabled = false;
    } else {
        selectedText = '';
        dom.textPreview.innerHTML = '<p class="placeholder-text">Select text on any webpage to verify</p>';
        dom.verifyBtn.disabled = true;
    }
}

function escapeHtml(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}

function toast(msg, dur = 3000) {
    dom.toastMsg.textContent = msg;
    dom.toast.classList.add('show');
    setTimeout(() => dom.toast.classList.remove('show'), dur);
}

function openModal(name) {
    const m = $(name + '-modal');
    if (m) m.style.display = 'flex';
}

function closeModal(name) {
    const m = $(name + '-modal');
    if (m) m.style.display = 'none';
}

// API
async function verify() {
    if (!selectedText || loading) return;
    
    loading = true;
    setStatus('loading', 'Analyzing...');
    showSection('loading');
    dom.verifyBtn.disabled = true;
    
    try {
        const resp = await fetch(`${settings.api}/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: selectedText })
        });
        
        const data = await resp.json();
        
        if (!resp.ok) throw new Error(data.error || 'Server error');
        
        if (data.success && data.result) {
            lastResult = data.result;
            showResults(data.result);
            setStatus('ok', 'Done');
            showSection('results');
        } else {
            throw new Error(data.error || 'No result');
        }
    } catch (e) {
        console.error(e);
        showError(e.message);
        setStatus('error', 'Error');
        showSection('error');
    } finally {
        loading = false;
        dom.verifyBtn.disabled = !selectedText;
    }
}

function showResults(result) {
    let html = result
        .replace(/\b(TRUE|VERIFIED)\b/gi, '<span class="verdict-true">$1</span>')
        .replace(/\b(FALSE|DEBUNKED)\b/gi, '<span class="verdict-false">$1</span>')
        .replace(/\b(MISLEADING|PARTIALLY TRUE|PARTIALLY FALSE|MIXED|INSUFFICIENT DATA)\b/gi, '<span class="verdict-misleading">$1</span>')
        .replace(/##\s*(.+)/g, '<strong>$1</strong>')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>');
    
    dom.resultsContent.innerHTML = html;
}

function showError(msg) {
    dom.errorTitle.textContent = 'Error';
    dom.errorMsg.textContent = msg.includes('fetch') ? 'Cannot connect to server' : msg;
}

// selection
function getSelection() {
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
        if (!tabs[0]?.id) return;
        
        chrome.tabs.sendMessage(tabs[0].id, { action: 'getSelection' }, resp => {
            if (chrome.runtime.lastError) return;
            updatePreview(resp);
        });
    });
}

// events
function setupEvents() {
    dom.themeBtn.onclick = toggleTheme;
    dom.verifyBtn.onclick = verify;
    dom.retryBtn.onclick = verify;
    
    dom.copyBtn.onclick = () => {
        if (lastResult) {
            navigator.clipboard.writeText(lastResult)
                .then(() => toast('Copied!'))
                .catch(() => toast('Copy failed'));
        }
    };
    
    dom.clearBtn.onclick = () => {
        lastResult = null;
        dom.resultsContent.innerHTML = '';
        showSection(null);
        setStatus('ok', 'Ready');
    };
    
    dom.helpBtn.onclick = () => openModal('help');
    dom.helpClose.onclick = () => closeModal('help');
    dom.settingsBtn.onclick = () => openModal('settings');
    dom.settingsClose.onclick = () => closeModal('settings');
    dom.saveBtn.onclick = saveSettings;
    
    // close modals on overlay click
    document.querySelectorAll('.modal-overlay').forEach(m => {
        m.onclick = e => { if (e.target === m) m.style.display = 'none'; };
    });
    
    // keyboard
    document.onkeydown = e => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal-overlay').forEach(m => m.style.display = 'none');
        }
        if (e.key === 'Enter' && !e.shiftKey && !loading && selectedText) {
            verify();
        }
    };
}

// init
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    loadSettings();
    setupEvents();
    
    if (settings.autoDetect) getSelection();
    
    setStatus('ok', 'Ready');
});
