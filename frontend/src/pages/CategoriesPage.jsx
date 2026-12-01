import { useCallback, useEffect, useState } from 'react'
import { Edit3, Plus, Tags, Trash2 } from 'lucide-react'
import api, { getApiError } from '../services/api'
import { useToast } from '../context/ToastContext'
import { ConfirmModal, EmptyState, LoadingState } from '../components/UI'

export default function CategoriesPage() {
  const { showToast } = useToast()
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingName, setEditingName] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadCategories = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/categories')
      setCategories(data)
    } catch (err) {
      showToast(getApiError(err, 'Failed to load categories'), 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!newName.trim()) return
    setCreating(true)
    try {
      await api.post('/categories', { name: newName.trim() })
      setNewName('')
      showToast('Personal category created')
      loadCategories()
    } catch (err) {
      showToast(getApiError(err, 'Failed to create category'), 'error')
    } finally {
      setCreating(false)
    }
  }

  const handleSaveEdit = async (categoryId) => {
    if (!editingName.trim()) return
    try {
      await api.put(`/categories/${categoryId}`, { name: editingName.trim() })
      setEditingId(null)
      showToast('Category renamed')
      loadCategories()
    } catch (err) {
      showToast(getApiError(err, 'Failed to update category'), 'error')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/categories/${deleteTarget.category_id}`)
      setDeleteTarget(null)
      showToast('Category deleted')
      loadCategories()
    } catch (err) {
      showToast(getApiError(err, 'Cannot delete category'), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const defaultCats = categories.filter((c) => c.is_default)
  const personalCats = categories.filter((c) => !c.is_default)

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Create Personal Category</div>
            <div className="card-subtitle">Add custom categories tailored to your personal spending</div>
          </div>
        </div>
        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 10, maxWidth: 480, flexWrap: 'wrap' }}>
          <input
            type="text"
            className="form-control"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="e.g., Subscriptions, Fitness, Freelance"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary" disabled={creating}>
            <Plus size={16} />
            {creating ? 'Adding...' : 'Add Category'}
          </button>
        </form>
      </div>

      {loading ? (
        <div className="card">
          <LoadingState message="Loading categories..." />
        </div>
      ) : (
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">My Personal Categories ({personalCats.length})</div>
                <div className="card-subtitle">Only visible and editable by you</div>
              </div>
            </div>
            {personalCats.length === 0 ? (
              <EmptyState
                icon={Tags}
                title="No personal categories yet"
                description="Create your first custom category above."
              />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {personalCats.map((cat) => (
                      <tr key={cat.category_id}>
                        <td>
                          {editingId === cat.category_id ? (
                            <div style={{ display: 'flex', gap: 8 }}>
                              <input
                                type="text"
                                className="form-control"
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                              />
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleSaveEdit(cat.category_id)}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontWeight: 600 }}>{cat.name}</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {editingId !== cat.category_id && (
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  setEditingId(cat.category_id)
                                  setEditingName(cat.name)
                                }}
                                title="Rename"
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => setDeleteTarget(cat)}
                                title="Delete"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <div className="card-title">System Default Categories ({defaultCats.length})</div>
                <div className="card-subtitle">Managed by system administrators</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {defaultCats.map((cat) => (
                <span key={cat.category_id} className="badge badge-muted" style={{ padding: '7px 14px', fontSize: '0.85rem' }}>
                  {cat.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Personal Category"
        message={
          deleteTarget
            ? `Delete category "${deleteTarget.name}"? Categories currently used by transactions or budgets cannot be deleted.`
            : ''
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </>
  )
}
