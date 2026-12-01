import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FolderKanban, ListOrdered, ShieldAlert, Tags, Users, Wallet } from 'lucide-react'
import api, { getApiError } from '../services/api'
import { LoadingState, StatCard, formatCurrency } from '../components/UI'

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      try {
        const { data } = await api.get('/admin/stats')
        if (active) setStats(data)
      } catch (err) {
        if (active) setError(getApiError(err, 'Failed to load admin statistics'))
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  if (loading) {
    return (
      <div className="card">
        <LoadingState message="Loading system usage overview..." />
      </div>
    )
  }

  if (error) {
    return <div className="alert-banner alert-danger">{error}</div>
  }

  return (
    <>
      <div className="stats-grid">
        <StatCard
          label="Total Registered Users"
          value={String(stats.total_users)}
          icon={Users}
          iconBg="#eef2ff"
          iconColor="#4f46e5"
        />
        <StatCard
          label="Active / Blocked Users"
          value={`${stats.active_users} / ${stats.blocked_users}`}
          icon={ShieldAlert}
          iconBg="#fffbeb"
          iconColor="#d97706"
        />
        <StatCard
          label="Total Transactions"
          value={String(stats.total_transactions)}
          icon={ListOrdered}
          iconBg="#ecfdf5"
          iconColor="#059669"
        />
        <StatCard
          label="Total Tracked Volume"
          value={formatCurrency(stats.total_transaction_volume)}
          icon={Wallet}
          iconBg="#fff1f2"
          iconColor="#e11d48"
        />
      </div>

      <div className="grid-3">
        <div className="card">
          <div className="stat-label">Active Monthly Budgets</div>
          <div className="stat-value">{stats.total_budgets}</div>
        </div>
        <div className="card">
          <div className="stat-label">Default Categories</div>
          <div className="stat-value">{stats.default_categories_count}</div>
        </div>
        <div className="card">
          <div className="stat-label">Custom User Categories</div>
          <div className="stat-value">{stats.custom_categories_count}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">User Account Controls</div>
              <div className="card-subtitle">Review registered users and manage access status</div>
            </div>
            <Users size={20} color="#4f46e5" />
          </div>
          <Link to="/admin/users" className="btn btn-primary btn-sm">
            Open User Management
          </Link>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Default Category Controls</div>
              <div className="card-subtitle">Add or remove system-wide default categories</div>
            </div>
            <FolderKanban size={20} color="#4f46e5" />
          </div>
          <Link to="/admin/categories" className="btn btn-primary btn-sm">
            <Tags size={15} /> Manage Default Categories
          </Link>
        </div>
      </div>
    </>
  )
}
