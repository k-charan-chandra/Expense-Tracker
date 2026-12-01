import { useCallback, useEffect, useState } from 'react'
import { CheckCircle, ShieldBan, Users } from 'lucide-react'
import api, { getApiError } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { EmptyState, LoadingState } from '../components/UI'

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth()
  const { showToast } = useToast()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState(null)
  const [search, setSearch] = useState('')

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/admin/users')
      setUsers(data)
    } catch (err) {
      showToast(getApiError(err, 'Failed to load users'), 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const handleToggleStatus = async (targetUser) => {
    const nextStatus = targetUser.status === 'active' ? 'blocked' : 'active'
    setUpdatingId(targetUser.user_id)
    try {
      await api.patch(`/admin/users/${targetUser.user_id}/status`, { status: nextStatus })
      showToast(`User ${targetUser.name} is now ${nextStatus}`)
      loadUsers()
    } catch (err) {
      showToast(getApiError(err, 'Failed to update user status'), 'error')
    } finally {
      setUpdatingId(null)
    }
  }

  const filtered = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <div className="card-title">Registered Users ({filtered.length})</div>
          <div className="card-subtitle">Block or unblock user access across the platform</div>
        </div>
        <input
          type="text"
          className="form-control"
          style={{ maxWidth: 260 }}
          placeholder="Search name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <LoadingState message="Loading users..." />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Users} title="No users matched your search" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Transactions</th>
                <th>Budgets</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => {
                const isSelf = u.user_id === currentUser?.user_id
                const isBlocked = u.status === 'blocked'
                return (
                  <tr key={u.user_id}>
                    <td>#{u.user_id}</td>
                    <td style={{ fontWeight: 600 }}>{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      <span className={`badge ${u.role === 'admin' ? 'badge-primary' : 'badge-muted'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${isBlocked ? 'badge-danger' : 'badge-income'}`}>
                        {u.status}
                      </span>
                    </td>
                    <td>{u.transaction_count}</td>
                    <td>{u.budget_count}</td>
                    <td style={{ textAlign: 'right' }}>
                      {isSelf ? (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Current Admin</span>
                      ) : (
                        <button
                          type="button"
                          className={`btn btn-sm ${isBlocked ? 'btn-success' : 'btn-danger'}`}
                          disabled={updatingId === u.user_id}
                          onClick={() => handleToggleStatus(u)}
                        >
                          {isBlocked ? <CheckCircle size={14} /> : <ShieldBan size={14} />}
                          {updatingId === u.user_id
                            ? 'Updating...'
                            : isBlocked
                            ? 'Unblock'
                            : 'Block'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
