import { useCallback, useEffect, useState } from 'react'
import { Edit3, PiggyBank, Plus, Trash2 } from 'lucide-react'
import api, { getApiError } from '../services/api'
import { useToast } from '../context/ToastContext'
import {
  BudgetAlertBanner,
  BudgetStatusBadge,
  ConfirmModal,
  EmptyState,
  LoadingState,
  formatCurrency,
  getCurrentMonth,
} from '../components/UI'

export default function BudgetsPage() {
  const { showToast } = useToast()
  const [month, setMonth] = useState(getCurrentMonth())
  const [budgets, setBudgets] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ category_id: '', limit_amount: '' })
  const [submitting, setSubmitting] = useState(false)
  const [editingBudgetId, setEditingBudgetId] = useState(null)
  const [editingLimit, setEditingLimit] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadBudgets = useCallback(async () => {
    setLoading(true)
    try {
      const [bRes, cRes] = await Promise.all([
        api.get('/budgets', { params: { month } }),
        api.get('/categories'),
      ])
      setBudgets(bRes.data)
      setCategories(cRes.data)
      setForm((prev) => ({
        ...prev,
        category_id: prev.category_id || (cRes.data[0] ? String(cRes.data[0].category_id) : ''),
      }))
    } catch (err) {
      showToast(getApiError(err, 'Failed to load budgets'), 'error')
    } finally {
      setLoading(false)
    }
  }, [month, showToast])

  useEffect(() => {
    loadBudgets()
  }, [loadBudgets])

  const handleCreate = async (e) => {
    e.preventDefault()
    const limitVal = parseFloat(form.limit_amount)
    if (!form.category_id || Number.isNaN(limitVal) || limitVal <= 0) {
      showToast('Select a category and enter a positive limit amount', 'error')
      return
    }
    setSubmitting(true)
    try {
      await api.post('/budgets', {
        category_id: Number(form.category_id),
        month,
        limit_amount: limitVal,
      })
      setForm((prev) => ({ ...prev, limit_amount: '' }))
      showToast('Monthly budget saved')
      loadBudgets()
    } catch (err) {
      showToast(getApiError(err, 'Could not create budget'), 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleUpdateLimit = async (budgetId) => {
    const val = parseFloat(editingLimit)
    if (Number.isNaN(val) || val <= 0) {
      showToast('Limit must be greater than 0', 'error')
      return
    }
    try {
      await api.put(`/budgets/${budgetId}`, { limit_amount: val })
      setEditingBudgetId(null)
      showToast('Budget limit updated')
      loadBudgets()
    } catch (err) {
      showToast(getApiError(err, 'Failed to update budget'), 'error')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/budgets/${deleteTarget.budget_id}`)
      setDeleteTarget(null)
      showToast('Budget removed')
      loadBudgets()
    } catch (err) {
      showToast(getApiError(err, 'Failed to delete budget'), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const alerts = budgets.filter((b) => b.alert_status === 'warning' || b.alert_status === 'exceeded')

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Set Monthly Category Budget</div>
            <div className="card-subtitle">
              Alerts trigger automatically at 80% (warning) and 100%+ (exceeded)
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label htmlFor="budget-month" className="form-label" style={{ margin: 0 }}>
              Month:
            </label>
            <input
              id="budget-month"
              type="month"
              className="form-control"
              style={{ width: 170 }}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </div>
        </div>

        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 210, flex: 1 }}>
            <label className="form-label">Category</label>
            <select
              className="form-control"
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              required
            >
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0, minWidth: 180, flex: 1 }}>
            <label className="form-label">Monthly Limit ($)</label>
            <input
              type="number"
              step="0.01"
              min="1"
              className="form-control"
              placeholder="e.g., 500.00"
              value={form.limit_amount}
              onChange={(e) => setForm({ ...form, limit_amount: e.target.value })}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Plus size={16} />
            {submitting ? 'Saving...' : 'Create Budget'}
          </button>
        </form>
      </div>

      {alerts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {alerts.map((a) => (
            <BudgetAlertBanner key={a.budget_id} alert={a} />
          ))}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div className="card-title">Budgets for {month}</div>
        </div>

        {loading ? (
          <LoadingState message="Calculating monthly budget usage..." />
        ) : budgets.length === 0 ? (
          <EmptyState
            icon={PiggyBank}
            title="No budgets for this month"
            description="Create a category budget above to track spending limits."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Limit</th>
                  <th>Spent</th>
                  <th>Remaining</th>
                  <th style={{ minWidth: 180 }}>Usage</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {budgets.map((b) => {
                  const barColor =
                    b.alert_status === 'exceeded'
                      ? 'var(--danger)'
                      : b.alert_status === 'warning'
                      ? 'var(--warning)'
                      : 'var(--income)'

                  return (
                    <tr key={b.budget_id}>
                      <td style={{ fontWeight: 600 }}>{b.category_name}</td>
                      <td>
                        {editingBudgetId === b.budget_id ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <input
                              type="number"
                              step="0.01"
                              min="1"
                              className="form-control"
                              style={{ width: 110 }}
                              value={editingLimit}
                              onChange={(e) => setEditingLimit(e.target.value)}
                            />
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleUpdateLimit(b.budget_id)}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setEditingBudgetId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          formatCurrency(b.limit_amount)
                        )}
                      </td>
                      <td>{formatCurrency(b.spent_amount)}</td>
                      <td style={{ color: b.remaining_amount < 0 ? 'var(--danger)' : 'var(--income)', fontWeight: 600 }}>
                        {formatCurrency(b.remaining_amount)}
                      </td>
                      <td>
                        <div className="progress-track" style={{ marginBottom: 4 }}>
                          <div
                            className="progress-fill"
                            style={{ width: `${Math.min(b.usage_percentage, 100)}%`, background: barColor }}
                          />
                        </div>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {b.usage_percentage}% used
                        </span>
                      </td>
                      <td>
                        <BudgetStatusBadge status={b.alert_status} />
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {editingBudgetId !== b.budget_id && (
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditingBudgetId(b.budget_id)
                                setEditingLimit(String(b.limit_amount))
                              }}
                              title="Edit limit"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => setDeleteTarget(b)}
                              title="Delete budget"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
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

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Budget"
        message={
          deleteTarget
            ? `Remove the ${deleteTarget.month} budget for ${deleteTarget.category_name}?`
            : ''
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </>
  )
}
