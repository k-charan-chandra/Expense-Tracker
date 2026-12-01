import { useState } from 'react'
import { KeyRound, Shield, User } from 'lucide-react'
import api, { getApiError } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export default function ProfileSettingsPage() {
  const { user } = useAuth()
  const { showToast } = useToast()

  const [form, setForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleChangePassword = async (e) => {
    e.preventDefault()
    setError('')
    if (form.new_password.length < 6) {
      setError('New password must be at least 6 characters')
      return
    }
    if (form.new_password !== form.confirm_password) {
      setError('New passwords do not match')
      return
    }
    setSubmitting(true)
    try {
      await api.put('/auth/change-password', {
        current_password: form.current_password,
        new_password: form.new_password,
      })
      setForm({ current_password: '', new_password: '', confirm_password: '' })
      showToast('Password updated successfully')
    } catch (err) {
      setError(getApiError(err, 'Failed to update password'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <User size={20} color="#4f46e5" />
            <div>
              <div className="card-title">Account Profile</div>
              <div className="card-subtitle">Your registered account details</div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div className="stat-label">Full Name</div>
            <div style={{ fontWeight: 600 }}>{user?.name}</div>
          </div>
          <div>
            <div className="stat-label">Email Address</div>
            <div style={{ fontWeight: 600 }}>{user?.email}</div>
          </div>
          <div style={{ display: 'flex', gap: 20 }}>
            <div>
              <div className="stat-label">Role</div>
              <span className="badge badge-primary">
                <Shield size={12} /> {user?.role}
              </span>
            </div>
            <div>
              <div className="stat-label">Account Status</div>
              <span className="badge badge-income">{user?.status}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <KeyRound size={20} color="#4f46e5" />
            <div>
              <div className="card-title">Change Password</div>
              <div className="card-subtitle">Use a strong password with at least 6 characters</div>
            </div>
          </div>
        </div>

        {error && (
          <div className="alert-banner alert-danger" style={{ marginBottom: 14 }}>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword}>
          <div className="form-group">
            <label className="form-label" htmlFor="cp-current">
              Current Password
            </label>
            <input
              id="cp-current"
              type="password"
              className="form-control"
              value={form.current_password}
              onChange={(e) => setForm({ ...form, current_password: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="cp-new">
              New Password
            </label>
            <input
              id="cp-new"
              type="password"
              className="form-control"
              value={form.new_password}
              onChange={(e) => setForm({ ...form, new_password: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="cp-confirm">
              Confirm New Password
            </label>
            <input
              id="cp-confirm"
              type="password"
              className="form-control"
              value={form.confirm_password}
              onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  )
}
