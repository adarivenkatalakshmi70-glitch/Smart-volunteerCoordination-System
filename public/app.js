/* ═══════════════════════════════════════════════════════════════
   Smart Volunteer Coordination System — Frontend Application
   (MongoDB-compatible: uses _id instead of id)
   ═══════════════════════════════════════════════════════════════ */

const API = '';
let currentPage = 'dashboard';
let userIdCounter = 1;

// Helper to get the ID from either MongoDB _id or plain id
function getId(obj) {
  return obj._id || obj.id;
}

// ─── Navigation ────────────────────────────────────────────────
function navigateTo(page) {
  currentPage = page;

  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.page === page);
  });

  document.querySelectorAll('.page').forEach(p => {
    p.classList.toggle('active', p.id === `page-${page}`);
  });

  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('active');

  switch (page) {
    case 'dashboard': loadDashboard(); break;
    case 'verify': loadVerifyPage(); break;
    case 'tasks': loadTasksPage(); break;
    case 'volunteers': loadVolunteersPage(); break;
  }
}

// ─── Init ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo(item.dataset.page);
    });
  });

  document.getElementById('menuToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebarOverlay').classList.toggle('active');
  });

  document.getElementById('sidebarOverlay').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('active');
  });

  document.getElementById('needForm').addEventListener('submit', handleCreateNeed);
  loadDashboard();
});

// ─── API Helpers ───────────────────────────────────────────────
async function api(endpoint, options = {}) {
  try {
    const res = await fetch(`${API}${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  } catch (err) {
    showToast(err.message, 'error');
    throw err;
  }
}

// ─── Dashboard ─────────────────────────────────────────────────
async function loadDashboard() {
  try {
    const [stats, needs] = await Promise.all([
      api('/api/stats'),
      api('/api/needs'),
    ]);

    animateCounter('stat-total', stats.totalNeeds);
    animateCounter('stat-pending', stats.pending);
    animateCounter('stat-assigned', stats.assigned);
    animateCounter('stat-completed', stats.completed);

    renderNeedsList(needs);
  } catch (err) {
    console.error('Failed to load dashboard:', err);
  }
}

function animateCounter(elementId, target) {
  const el = document.getElementById(elementId);
  const current = parseInt(el.textContent) || 0;
  if (current === target) return;

  const duration = 400;
  const start = performance.now();

  function update(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(current + (target - current) * eased);
    if (progress < 1) requestAnimationFrame(update);
  }

  requestAnimationFrame(update);
}

function renderNeedsList(needs) {
  const container = document.getElementById('needsList');

  if (needs.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
        </svg>
        <p>No community needs reported yet</p>
        <button class="btn btn-outline" onclick="navigateTo('report')">Report the first need</button>
      </div>`;
    return;
  }

  container.innerHTML = needs.map(need => `
    <div class="need-card" onclick="navigateTo('verify')" title="Click to verify">
      <div class="need-card-info">
        <div class="need-card-title">${escapeHtml(need.title)}</div>
        <div class="need-card-meta">
          <span class="need-meta-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            ${escapeHtml(need.location)}
          </span>
          <span class="need-meta-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${timeAgo(need.createdAt)}
          </span>
          ${need.assignedVolunteer ? `
          <span class="need-meta-item">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            ${escapeHtml(need.assignedVolunteer)}
          </span>` : ''}
        </div>
      </div>
      <div class="need-card-right">
        ${renderConfidenceRing(need.confidenceScore)}
        <span class="status-badge status-${need.status}">${need.status}</span>
      </div>
    </div>
  `).join('');
}

function renderConfidenceRing(score) {
  const circumference = 2 * Math.PI * 18;
  const offset = circumference - (score / 100) * circumference;
  let color = '#64748b';
  if (score >= 70) color = '#22c55e';
  else if (score >= 40) color = '#eab308';
  else if (score > 0) color = '#f97316';

  return `
    <div class="confidence-display">
      <div class="confidence-ring">
        <svg viewBox="0 0 44 44">
          <circle class="ring-bg" cx="22" cy="22" r="18"/>
          <circle class="ring-fill" cx="22" cy="22" r="18"
            stroke="${color}"
            stroke-dasharray="${circumference}"
            stroke-dashoffset="${offset}"/>
        </svg>
        <span class="confidence-value" style="color:${color}">${score}%</span>
      </div>
      <span class="confidence-label">Confidence</span>
    </div>`;
}

// ─── Create Need ───────────────────────────────────────────────
async function handleCreateNeed(e) {
  e.preventDefault();

  const btn = document.getElementById('submitNeedBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="loading">Submitting...</span>';

  try {
    const title = document.getElementById('needTitle').value.trim();
    const description = document.getElementById('needDescription').value.trim();
    const location = document.getElementById('needLocation').value.trim();

    await api('/api/needs', {
      method: 'POST',
      body: JSON.stringify({ title, description, location }),
    });

    showToast('Need reported successfully! It\'s now pending verification.', 'success');
    document.getElementById('needForm').reset();
    navigateTo('dashboard');
  } catch (err) {
    console.error('Failed to create need:', err);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
      Submit Need`;
  }
}

// ─── Verification Page ─────────────────────────────────────────
async function loadVerifyPage() {
  try {
    const needs = await api('/api/needs');
    const pendingNeeds = needs.filter(n => n.status === 'pending');
    const container = document.getElementById('verifyList');

    if (pendingNeeds.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
          </svg>
          <p>All needs have been verified! 🎉</p>
          <button class="btn btn-outline" onclick="navigateTo('dashboard')">Back to Dashboard</button>
        </div>`;
      return;
    }

    const needsWithVerifications = await Promise.all(
      pendingNeeds.map(async (need) => {
        const nid = getId(need);
        const verifications = await api(`/api/needs/${nid}/verifications`);
        return { ...need, verifications };
      })
    );

    container.innerHTML = needsWithVerifications.map(need => {
      const nid = getId(need);
      const confirms = need.verifications.filter(v => v.response === 'confirm').length;
      const rejects = need.verifications.filter(v => v.response === 'reject').length;
      const total = need.verifications.length;

      return `
        <div class="verify-card" id="verify-card-${nid}">
          <div class="verify-card-header">
            <div class="verify-card-title">${escapeHtml(need.title)}</div>
            ${renderConfidenceRing(need.confidenceScore)}
          </div>
          <div class="verify-card-desc">${escapeHtml(need.description)}</div>
          <div class="verify-stats">
            <div class="verify-stat">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              ${escapeHtml(need.location)}
            </div>
            <div class="verify-stat">
              Responses: <span class="verify-stat-value">${total}</span>
            </div>
            <div class="verify-stat" style="color: var(--status-verified)">
              Confirms: <span class="verify-stat-value">${confirms}</span>
            </div>
            <div class="verify-stat" style="color: var(--danger)">
              Rejects: <span class="verify-stat-value">${rejects}</span>
            </div>
          </div>
          <div class="verify-card-footer">
            <div class="verify-meta">
              <div class="verify-meta-item">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                ${timeAgo(need.createdAt)}
              </div>
            </div>
            <div class="verify-actions">
              <button class="btn btn-confirm" onclick="verifyNeed('${nid}', 'confirm')" id="btn-confirm-${nid}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                Confirm
              </button>
              <button class="btn btn-reject" onclick="verifyNeed('${nid}', 'reject')" id="btn-reject-${nid}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                Reject
              </button>
            </div>
          </div>
        </div>`;
    }).join('');
  } catch (err) {
    console.error('Failed to load verify page:', err);
  }
}

async function verifyNeed(needId, response) {
  const confirmBtn = document.getElementById(`btn-confirm-${needId}`);
  const rejectBtn = document.getElementById(`btn-reject-${needId}`);

  if (confirmBtn) confirmBtn.disabled = true;
  if (rejectBtn) rejectBtn.disabled = true;

  try {
    const userId = 'user_' + userIdCounter++;
    const result = await api(`/api/needs/${needId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ userId, response }),
    });

    const actionText = response === 'confirm' ? 'confirmed' : 'rejected';
    showToast(`Need ${actionText}! Confidence: ${result.need.confidenceScore}%`, 
      response === 'confirm' ? 'success' : 'warning');

    if (result.need.status === 'verified' || result.need.status === 'assigned') {
      showToast('🎉 Need verified! Volunteer assigned automatically.', 'info');
    }

    setTimeout(() => loadVerifyPage(), 500);
  } catch (err) {
    if (confirmBtn) confirmBtn.disabled = false;
    if (rejectBtn) rejectBtn.disabled = false;
  }
}

// ─── Tasks Page ────────────────────────────────────────────────
async function loadTasksPage() {
  try {
    const tasks = await api('/api/tasks');
    const container = document.getElementById('tasksList');

    if (tasks.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
            <polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
          </svg>
          <p>No tasks assigned yet</p>
          <p style="font-size: 0.8rem; color: var(--text-muted)">Tasks are created when needs reach 70% confidence</p>
        </div>`;
      return;
    }

    container.innerHTML = tasks.map(task => {
      const tid = getId(task);
      return `
      <div class="task-card" id="task-card-${tid}">
        <div class="task-card-header">
          <div class="task-card-title">${task.need ? escapeHtml(task.need.title) : 'Unknown Need'}</div>
          <span class="status-badge status-${task.status}">${task.status}</span>
        </div>
        <div class="task-card-body">
          <div class="task-detail">
            <span class="task-detail-label">Assigned Volunteer</span>
            <span class="task-detail-value">${task.volunteer ? escapeHtml(task.volunteer.name) : (task.volunteerName || 'N/A')}</span>
          </div>
          <div class="task-detail">
            <span class="task-detail-label">Location</span>
            <span class="task-detail-value">${task.need ? escapeHtml(task.need.location) : 'N/A'}</span>
          </div>
          <div class="task-detail">
            <span class="task-detail-label">Assigned At</span>
            <span class="task-detail-value">${formatDate(task.assignedAt)}</span>
          </div>
          ${task.completedAt ? `
          <div class="task-detail">
            <span class="task-detail-label">Completed At</span>
            <span class="task-detail-value">${formatDate(task.completedAt)}</span>
          </div>` : ''}
        </div>
        <div class="task-card-footer">
          ${task.status === 'assigned' ? `
            <button class="btn btn-complete" onclick="completeTask('${tid}')" id="btn-complete-${tid}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
              Mark as Completed
            </button>
          ` : `
            <div class="task-completed-badge">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
              Task Completed
            </div>
          `}
        </div>
      </div>`;
    }).join('');
  } catch (err) {
    console.error('Failed to load tasks:', err);
  }
}

async function completeTask(taskId) {
  const btn = document.getElementById(`btn-complete-${taskId}`);
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="loading">Completing...</span>';
  }

  try {
    await api(`/api/tasks/${taskId}/complete`, { method: 'PATCH' });
    showToast('🎉 Task completed successfully!', 'success');
    loadTasksPage();
  } catch (err) {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
        Mark as Completed`;
    }
  }
}

// ─── Volunteers Page ───────────────────────────────────────────
async function loadVolunteersPage() {
  try {
    const volunteers = await api('/api/volunteers');
    const container = document.getElementById('volunteersGrid');

    const avatarColors = [
      'linear-gradient(135deg, #6366f1, #8b5cf6)',
      'linear-gradient(135deg, #3b82f6, #06b6d4)',
      'linear-gradient(135deg, #10b981, #059669)',
      'linear-gradient(135deg, #f59e0b, #d97706)',
      'linear-gradient(135deg, #ef4444, #dc2626)',
      'linear-gradient(135deg, #ec4899, #be185d)',
    ];

    container.innerHTML = volunteers.map((vol, i) => `
      <div class="volunteer-card">
        <div class="volunteer-header">
          <div class="volunteer-avatar" style="background: ${avatarColors[i % avatarColors.length]}">
            ${vol.name.charAt(0)}
          </div>
          <div class="volunteer-name">${escapeHtml(vol.name)}</div>
        </div>
        <div class="volunteer-meta">
          <div class="volunteer-detail">
            <span class="volunteer-detail-label">Location</span>
            <span class="volunteer-detail-value">${escapeHtml(vol.location)}</span>
          </div>
          <div class="volunteer-detail">
            <span class="volunteer-detail-label">Availability</span>
            <span class="volunteer-detail-value">
              <span class="availability-dot ${vol.availability ? 'available' : 'unavailable'}"></span>
              ${vol.availability ? 'Available' : 'Assigned'}
            </span>
          </div>
          <div class="volunteer-detail">
            <span class="volunteer-detail-label">Rating</span>
            <span class="volunteer-detail-value">
              <span class="rating-stars">${renderStars(vol.rating)}</span>
              <span style="margin-left: 4px; font-size: 0.75rem; color: var(--text-muted)">${vol.rating}</span>
            </span>
          </div>
        </div>
      </div>
    `).join('');
  } catch (err) {
    console.error('Failed to load volunteers:', err);
  }
}

function renderStars(rating) {
  const full = Math.floor(rating);
  const empty = 5 - full;
  return '★'.repeat(full).split('').map(s => `<span class="star">${s}</span>`).join('')
       + '★'.repeat(empty).split('').map(s => `<span class="star empty">${s}</span>`).join('');
}

// ─── Toast Notifications ───────────────────────────────────────
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const icons = {
    success: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    error: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    warning: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#eab308" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6366f1" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
  };

  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.info}</span>
    <span class="toast-message">${message}</span>
    <button class="toast-close" onclick="this.parentElement.remove()">×</button>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'slideOutToast 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ─── Utility Functions ─────────────────────────────────────────
function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function timeAgo(dateStr) {
  const now = new Date();
  const date = new Date(dateStr);
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  return new Date(dateStr).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
