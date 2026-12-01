import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'

export function formatCurrency(value) {
  const num = Number(value || 0)
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)
}

export function getCurrentMonth() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export function getTodayISO() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="state-box">
      <div className="spinner" />
      <span>{message}</span>
    </div>
  )
}

export function EmptyState({ icon: Icon = Info, title = 'No data found', description, action }) {
  return (
    <div className="state-box">
      <Icon size={34} color="#94a3b8" />
      <div style={{ fontWeight: 600, color: '#334155' }}>{title}</div>
      {description && <div style={{ fontSize: '0.86rem', maxWidth: 360 }}>{description}</div>}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  )
}

export function StatCard({ label, value, icon: Icon, iconBg, iconColor, valueColor }) {
  return (
    <div className="stat-card">
      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value" style={valueColor ? { color: valueColor } : undefined}>
          {value}
        </div>
      </div>
      {Icon && (
        <div className="stat-icon" style={{ background: iconBg || '#eef2ff', color: iconColor || '#4f46e5' }}>
          <Icon size={20} />
        </div>
      )}
    </div>
  )
}

export function BudgetAlertBanner({ alert }) {
  const isExceeded = alert.alert_status === 'exceeded'
  return (
    <div className={`alert-banner ${isExceeded ? 'alert-danger' : 'alert-warning'}`}>
      <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
      <div>
        <strong>{alert.category_name}</strong>: {alert.alert_message} (Spent{' '}
        {formatCurrency(alert.spent_amount)} of {formatCurrency(alert.limit_amount)})
      </div>
    </div>
  )
}

export function BudgetStatusBadge({ status }) {
  if (status === 'exceeded') {
    return <span className="badge badge-danger">Exceeded (100%+)</span>
  }
  if (status === 'warning') {
    return <span className="badge badge-warning">Warning (80%+)</span>
  }
  return (
    <span className="badge badge-income">
      <CheckCircle2 size={12} /> On Track
    </span>
  )
}

export function ConfirmModal({ open, title, message, confirmLabel = 'Delete', onConfirm, onCancel, loading }) {
  if (!open) return null
  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <h3 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: 8 }}>{title}</h3>
        <p style={{ fontSize: '0.9rem', color: '#475569', marginBottom: 20 }}>{message}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={loading}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={loading}>
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
