import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Edit3, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import api, { getApiError } from '../services/api'
import { useToast } from '../context/ToastContext'
import { ConfirmModal, EmptyState, LoadingState, formatCurrency } from '../components/UI'

const INITIAL_FILTERS = {
  q: '',
  type: '',
  category_id: '',
  start_date: '',
  end_date: '',
  min_amount: '',
  max_amount: '',
}

export default function TransactionsPage() {
  const { showToast } = useToast()
  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const [transactions, setTransactions] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const buildQueryParams = useCallback((f) => {
    const params = {}
    if (f.q.trim()) params.q = f.q.trim()
    if (f.type) params.type = f.type
    if (f.category_id) params.category_id = f.category_id
    if (f.start_date) params.start_date = f.start_date
    if (f.end_date) params.end_date = f.end_date
    if (f.min_amount !== '') params.min_amount = f.min_amount
    if (f.max_amount !== '') params.max_amount = f.max_amount
    return params
  }, [])

  const loadData = useCallback(
    async (activeFilters) => {
      setLoading(true)
      setError('')
      try {
        const [txRes, catRes] = await Promise.all([
          api.get('/transactions', { params: buildQueryParams(activeFilters) }),
          api.get('/categories'),
        ])
        setTransactions(txRes.data)
        setCategories(catRes.data)
      } catch (err) {
        setError(getApiError(err, 'Failed to load transactions'))
      } finally {
        setLoading(false)
      }
    },
    [buildQueryParams]
  )

  useEffect(() => {
    loadData(INITIAL_FILTERS)
  }, [loadData])

  const handleApplyFilters = (e) => {
    e.preventDefault()
    loadData(filters)
  }

  const handleReset = () => {
    setFilters(INITIAL_FILTERS)
    loadData(INITIAL_FILTERS)
  }

  const handleExportCsv = async () => {
    setExporting(true)
    try {
      const response = await api.get('/transactions/export', {
        params: buildQueryParams(filters),
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'transactions.csv')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      showToast('CSV exported successfully')
    } catch (err) {
      showToast(getApiError(err, 'Failed to export CSV'), 'error')
    } finally {
      setExporting(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/transactions/${deleteTarget.transaction_id}`)
      showToast('Transaction deleted')
      setDeleteTarget(null)
      loadData(filters)
    } catch (err) {
      showToast(getApiError(err, 'Failed to delete transaction'), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Search & Filter Transactions</div>
            <div className="card-subtitle">Filter by keyword, type, category, date range, or amount</div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv} disabled={exporting}>
              <Download size={15} />
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
            <Link to="/transactions/new" className="btn btn-primary btn-sm">
              <Plus size={15} /> Add Transaction
            </Link>
          </div>
        </div>

        <form onSubmit={handleApplyFilters}>
          <div className="filter-bar">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Search</label>
              <input
                type="text"
                className="form-control"
                placeholder="Note or category..."
                value={filters.q}
                onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Type</label>
              <select
                className="form-control"
                value={filters.type}
                onChange={(e) => setFilters({ ...filters, type: e.target.value })}
              >
                <option value="">All Types</option>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Category</label>
              <select
                className="form-control"
                value={filters.category_id}
                onChange={(e) => setFilters({ ...filters, category_id: e.target.value })}
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Start Date</label>
              <input
                type="date"
                className="form-control"
                value={filters.start_date}
                onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">End Date</label>
              <input
                type="date"
                className="form-control"
                value={filters.end_date}
                onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'end',
              justifyContent: 'space-between',
              gap: 12,
              marginTop: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <div className="form-group" style={{ marginBottom: 0, width: 150 }}>
                <label className="form-label">Min Amount</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-control"
                  placeholder="0.00"
                  value={filters.min_amount}
                  onChange={(e) => setFilters({ ...filters, min_amount: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0, width: 150 }}>
                <label className="form-label">Max Amount</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-control"
                  placeholder="Any"
                  value={filters.max_amount}
                  onChange={(e) => setFilters({ ...filters, max_amount: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleReset}>
                <RotateCcw size={14} /> Reset
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                <Search size={14} /> Apply Filters
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Transaction History ({transactions.length})</div>
        </div>

        {loading ? (
          <LoadingState message="Loading transactions..." />
        ) : error ? (
          <div className="alert-banner alert-danger">{error}</div>
        ) : transactions.length === 0 ? (
          <EmptyState
            title="No matching transactions"
            description="Try clearing filters or record a new income or expense."
            action={
              <Link to="/transactions/new" className="btn btn-primary btn-sm">
                <Plus size={15} /> Add Transaction
              </Link>
            }
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Note</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.transaction_id}>
                    <td>{tx.date}</td>
                    <td>
                      <span className={`badge ${tx.type === 'income' ? 'badge-income' : 'badge-expense'}`}>
                        {tx.type}
                      </span>
                    </td>
                    <td>{tx.category_name}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{tx.note || '—'}</td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: tx.type === 'income' ? 'var(--income)' : 'var(--expense)',
                      }}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatCurrency(tx.amount)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <Link
                          to={`/transactions/${tx.transaction_id}/edit`}
                          className="btn btn-secondary btn-sm"
                          title="Edit"
                        >
                          <Edit3 size={14} />
                        </Link>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setDeleteTarget(tx)}
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Transaction"
        message={
          deleteTarget
            ? `Are you sure you want to delete this ${deleteTarget.type} of ${formatCurrency(deleteTarget.amount)} (${deleteTarget.category_name})?`
            : ''
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </>
  )
}
