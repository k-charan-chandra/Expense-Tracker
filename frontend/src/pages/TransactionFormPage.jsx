import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Save } from 'lucide-react'
import api, { getApiError } from '../services/api'
import { useToast } from '../context/ToastContext'
import { LoadingState, getTodayISO } from '../components/UI'

export default function TransactionFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [categories, setCategories] = useState([])
  const [form, setForm] = useState({
    type: 'expense',
    category_id: '',
    amount: '',
    date: getTodayISO(),
    note: '',
  })
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function init() {
      setLoading(true)
      setError('')
      try {
        const catRes = await api.get('/categories')
        if (!active) return
        setCategories(catRes.data)

        if (isEdit) {
          const txRes = await api.get(`/transactions/${id}`)
          if (!active) return
          const tx = txRes.data
          setForm({
            type: tx.type,
            category_id: String(tx.category_id),
            amount: String(tx.amount),
            date: tx.date,
            note: tx.note || '',
          })
        } else if (catRes.data.length > 0) {
          setForm((prev) => ({
            ...prev,
            category_id: String(catRes.data[0].category_id),
          }))
        }
      } catch (err) {
        if (active) setError(getApiError(err, 'Unable to load form data'))
      } finally {
        if (active) setLoading(false)
      }
    }
    init()
    return () => {
      active = false
    }
  }, [id, isEdit])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const numericAmount = parseFloat(form.amount)
    if (!form.category_id) {
      setError('Please select a category')
      return
    }
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      setError('Amount must be greater than zero')
      return
    }
    if (!form.date) {
      setError('Date is required')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        type: form.type,
        category_id: Number(form.category_id),
        amount: numericAmount,
        date: form.date,
        note: form.note.trim() || null,
      }
      if (isEdit) {
        await api.put(`/transactions/${id}`, payload)
        showToast('Transaction updated successfully')
      } else {
        await api.post('/transactions', payload)
        showToast('Transaction added successfully')
      }
      navigate('/transactions')
    } catch (err) {
      setError(getApiError(err, 'Failed to save transaction'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <div style={{ marginBottom: 14 }}>
        <Link to="/transactions" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} /> Back to Transactions
        </Link>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">{isEdit ? 'Edit Transaction' : 'Add New Transaction'}</div>
            <div className="card-subtitle">
              {isEdit ? 'Update amount, category, date, or note' : 'Record an income or expense entry'}
            </div>
          </div>
        </div>

        {loading ? (
          <LoadingState message="Preparing form..." />
        ) : (
          <form onSubmit={handleSubmit}>
            {error && (
              <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
                <span>{error}</span>
              </div>
            )}

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="tx-type">
                  Transaction Type
                </label>
                <select
                  id="tx-type"
                  className="form-control"
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="tx-category">
                  Category
                </label>
                <select
                  id="tx-category"
                  className="form-control"
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  required
                >
                  <option value="">Select category</option>
                  {categories.map((c) => (
                    <option key={c.category_id} value={c.category_id}>
                      {c.name} {c.is_default ? '' : '(Custom)'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="tx-amount">
                  Amount ($)
                </label>
                <input
                  id="tx-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="form-control"
                  placeholder="0.00"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="tx-date">
                  Date
                </label>
                <input
                  id="tx-date"
                  type="date"
                  className="form-control"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="tx-note">
                Note (Optional)
              </label>
              <textarea
                id="tx-note"
                rows={3}
                className="form-control"
                placeholder="Add description or merchant name..."
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Link to="/transactions" className="btn btn-secondary">
                Cancel
              </Link>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Save size={16} />
                {submitting ? 'Saving...' : isEdit ? 'Update Transaction' : 'Save Transaction'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
