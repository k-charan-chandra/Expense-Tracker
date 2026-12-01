import { useCallback, useEffect, useState } from 'react'
import { BarChart3, Download } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api, { getApiError } from '../services/api'
import { useToast } from '../context/ToastContext'
import { EmptyState, LoadingState, StatCard, formatCurrency, getCurrentMonth } from '../components/UI'

const COLORS = ['#4f46e5', '#059669', '#e11d48', '#d97706', '#0284c7', '#7c3aed', '#0d9488']

export default function ReportsPage() {
  const { showToast } = useToast()
  const [mode, setMode] = useState('month')
  const [month, setMonth] = useState(getCurrentMonth())
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchReport = useCallback(async (params) => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/reports/overview', { params })
      setReport(data)
    } catch (err) {
      setError(getApiError(err, 'Failed to load financial report'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchReport({ month })
  }, [fetchReport, month])

  const handleApplyRange = (e) => {
    e.preventDefault()
    if (mode === 'month') {
      fetchReport({ month })
    } else if (startDate && endDate) {
      fetchReport({ start_date: startDate, end_date: endDate })
    } else {
      showToast('Select both start date and end date', 'warning')
    }
  }

  const handleExportRangeCsv = async () => {
    if (!report) return
    try {
      const res = await api.get('/transactions/export', {
        params: { start_date: report.start_date, end_date: report.end_date },
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `report_${report.start_date}_to_${report.end_date}.csv`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      showToast('Report CSV exported')
    } catch (err) {
      showToast(getApiError(err, 'Failed to export report CSV'), 'error')
    }
  }

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Financial Reports & Analytics</div>
            <div className="card-subtitle">Inspect income, spending breakdown, and net savings</div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportRangeCsv} disabled={!report}>
            <Download size={15} /> Export Period CSV
          </button>
        </div>

        <form onSubmit={handleApplyRange} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Filter Mode</label>
            <select className="form-control" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="month">By Month</option>
              <option value="range">Custom Date Range</option>
            </select>
          </div>

          {mode === 'month' ? (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Month</label>
              <input
                type="month"
                className="form-control"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </div>
          ) : (
            <>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Start Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">End Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </>
          )}

          <button type="submit" className="btn btn-primary">
            Generate Report
          </button>
        </form>
      </div>

      {loading ? (
        <div className="card">
          <LoadingState message="Generating report..." />
        </div>
      ) : error ? (
        <div className="alert-banner alert-danger">{error}</div>
      ) : report ? (
        <>
          <div className="stats-grid">
            <StatCard label="Period Income" value={formatCurrency(report.total_income)} valueColor="#059669" />
            <StatCard label="Period Expenses" value={formatCurrency(report.total_expenses)} valueColor="#e11d48" />
            <StatCard
              label="Net Savings"
              value={formatCurrency(report.net_savings)}
              valueColor={report.net_savings >= 0 ? '#4f46e5' : '#dc2626'}
            />
            <StatCard label="Transactions" value={String(report.transaction_count)} icon={BarChart3} />
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div className="card-title">Expense Distribution</div>
              </div>
              {report.expense_by_category.length === 0 ? (
                <EmptyState title="No expenses in selected period" />
              ) : (
                <div style={{ width: '100%', height: 290 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={report.expense_by_category}
                        dataKey="total_amount"
                        nameKey="category_name"
                        cx="50%"
                        cy="50%"
                        outerRadius={95}
                        label={({ category_name, percentage }) => `${category_name} (${percentage}%)`}
                      >
                        {report.expense_by_category.map((e, i) => (
                          <Cell key={e.category_id} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => formatCurrency(v)} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <div className="card-title">Monthly Cashflow Comparison</div>
              </div>
              <div style={{ width: '100%', height: 290 }}>
                <ResponsiveContainer>
                  <BarChart data={report.monthly_trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip formatter={(v) => formatCurrency(v)} />
                    <Legend />
                    <Bar dataKey="income" name="Income" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses" fill="#e11d48" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div className="card-title">Expenses by Category</div>
              </div>
              {report.expense_by_category.length === 0 ? (
                <EmptyState title="No expense records" />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Share</th>
                        <th style={{ textAlign: 'right' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.expense_by_category.map((row) => (
                        <tr key={row.category_id}>
                          <td style={{ fontWeight: 600 }}>{row.category_name}</td>
                          <td>{row.percentage}%</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--expense)' }}>
                            {formatCurrency(row.total_amount)}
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
                <div className="card-title">Income by Category</div>
              </div>
              {report.income_by_category.length === 0 ? (
                <EmptyState title="No income records" />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Share</th>
                        <th style={{ textAlign: 'right' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.income_by_category.map((row) => (
                        <tr key={row.category_id}>
                          <td style={{ fontWeight: 600 }}>{row.category_name}</td>
                          <td>{row.percentage}%</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--income)' }}>
                            {formatCurrency(row.total_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </>
  )
}
