import { useCallback, useEffect, useState } from 'react'
import { Plus, Tags, Trash2 } from 'lucide-react'
import api, { getApiError } from '../services/api'
import { useToast } from '../context/ToastContext'
import { ConfirmModal, EmptyState, LoadingState } from '../components/UI'

export default function AdminCategoriesPage() {
  const { showToast } = useToast()
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadDefaults = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/admin/categories')
      setCategories(data)
    } catch (err) {
      showToast(getApiError(err, 'Failed to load default categories'), 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadDefaults()
  }, [loadDefaults])

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    setCreating(true)
    try {
      await api.post('/admin/categories', { name: name.trim() })
      setName('')
      showToast('Default category added')
      loadDefaults()
    } catch (err) {
      showToast(getApiError(err, 'Failed to add default category'), 'error')
    } finally {
      setCreating(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/admin/categories/${deleteTarget.category_id}`)
      setDeleteTarget(null)
      showToast('Default category removed')
      loadDefaults()
    } catch (err) {
      showToast(getApiError(err, 'Cannot remove default category'), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Add Default Category</div>
            <div className="card-subtitle">Default categories are available to every user</div>
          </div>
        </div>
        <form onSubmit={handleAdd} style={{ display: 'flex', gap: 10, maxWidth: 460, flexWrap: 'wrap' }}>
          <input
            type="text"
            className="form-control"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="e.g., Utilities, Insurance, Taxes"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary" disabled={creating}>
            <Plus size={16} />
            {creating ? 'Adding...' : 'Add Default'}
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">System Default Categories ({categories.length})</div>
        </div>

        {loading ? (
          <LoadingState message="Loading default categories..." />
        ) : categories.length === 0 ? (
          <EmptyState icon={Tags} title="No default categories configured" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Category Name</th>
                  <th>Scope</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.category_id}>
                    <td>#{cat.category_id}</td>
                    <td style={{ fontWeight: 600 }}>{cat.name}</td>
                    <td>
                      <span className="badge badge-primary">System Default</span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => setDeleteTarget(cat)}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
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
        title="Remove Default Category"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.name}" from system defaults? Categories referenced by existing transactions or budgets cannot be removed.`
            : ''
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </>
  )
}
